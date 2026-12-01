import os
import platform
import resource
import shutil
import sys
import time
from datetime import timedelta

import django
from django.conf import settings
from django.db import connection
from django.db.models import Count, Sum
from django.db.models.functions import Length
from django.utils import timezone

PROCESS_START_MONOTONIC = time.monotonic()
PROCESS_STARTED_AT = timezone.now()


def _read_int_file(path):
    """Read an integer from a Linux sysfs/cgroup file, returning None on sentinel or error."""
    try:
        with open(path, 'r', encoding='utf-8') as fh:
            raw = fh.read().strip()
        if not raw or raw == 'max':
            return None
        val = int(raw)
        if val <= 0 or val >= 10**14:
            return None
        return val
    except Exception:
        return None


def _read_cgroup_memory():
    """Return (used_bytes, limit_bytes, source) from cgroup v2/v1, /proc/meminfo, or None."""
    # cgroup v2 (Railway / modern Docker Linux)
    v2_curr = _read_int_file('/sys/fs/cgroup/memory.current')
    v2_max = _read_int_file('/sys/fs/cgroup/memory.max')
    if v2_curr is not None:
        return v2_curr, v2_max, 'cgroup_v2'

    # cgroup v1 fallback
    v1_curr = _read_int_file('/sys/fs/cgroup/memory/memory.usage_in_bytes')
    v1_max = _read_int_file('/sys/fs/cgroup/memory/memory.limit_in_bytes')
    if v1_curr is not None:
        return v1_curr, v1_max, 'cgroup_v1'

    # /proc/meminfo fallback
    try:
        info = {}
        with open('/proc/meminfo', 'r', encoding='utf-8') as fh:
            for line in fh:
                parts = line.split(':')
                if len(parts) == 2:
                    num = parts[1].strip().split()[0]
                    info[parts[0]] = int(num) * 1024
        total = info.get('MemTotal')
        avail = info.get('MemAvailable')
        if total and avail is not None:
            return total - avail, total, 'proc_meminfo'
    except Exception:
        pass

    return None, None, 'process_rusage'


def _read_process_rss_bytes():
    """Return current process resident memory (RSS) in bytes."""
    try:
        with open('/proc/self/status', 'r', encoding='utf-8') as fh:
            for line in fh:
                if line.startswith('VmRSS:'):
                    kb = int(line.split()[1])
                    return kb * 1024
    except Exception:
        pass
    try:
        rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        # Linux reports KB, macOS/Darwin reports bytes
        return rss if sys.platform == 'darwin' else rss * 1024
    except Exception:
        return None


def _read_cgroup_cpu_vcpus():
    """Return container vCPU quota if constrained by cgroup v2/v1."""
    try:
        with open('/sys/fs/cgroup/cpu.max', 'r', encoding='utf-8') as fh:
            parts = fh.read().strip().split()
        if len(parts) == 2 and parts[0] != 'max':
            quota = int(parts[0])
            period = int(parts[1])
            if period > 0:
                return round(quota / period, 2)
    except Exception:
        pass

    quota = _read_int_file('/sys/fs/cgroup/cpu/cpu.cfs_quota_us')
    period = _read_int_file('/sys/fs/cgroup/cpu/cpu.cfs_period_us')
    if quota and period:
        return round(quota / period, 2)
    return None


def _bytes_to_mb(value):
    if value is None:
        return None
    return round(value / (1024 * 1024), 2)


def _bytes_to_gb(value):
    if value is None:
        return None
    return round(value / (1024 * 1024 * 1024), 2)


def _get_optional_env_float(name):
    raw = os.environ.get(name, '').strip()
    if not raw:
        return None
    try:
        val = float(raw)
        return val if val > 0 else None
    except ValueError:
        return None


def _collect_media_disk_stats():
    """Walk MEDIA_ROOT to measure disk usage and file counts by subfolder."""
    media_root = str(getattr(settings, 'MEDIA_ROOT', '') or '')
    total_bytes = 0
    total_files = 0
    folders = {}

    if media_root and os.path.isdir(media_root):
        for root, _, files in os.walk(media_root):
            rel_root = os.path.relpath(root, media_root)
            bucket = 'root' if rel_root == '.' else rel_root.split(os.sep)[0]
            if bucket not in folders:
                folders[bucket] = {'files': 0, 'bytes': 0}
            for fname in files:
                fpath = os.path.join(root, fname)
                try:
                    fsize = os.path.getsize(fpath)
                except OSError:
                    fsize = 0
                total_files += 1
                total_bytes += fsize
                folders[bucket]['files'] += 1
                folders[bucket]['bytes'] += fsize

    folder_summary = [
        {'folder': k, 'files': v['files'], 'size_mb': _bytes_to_mb(v['bytes'])}
        for k, v in sorted(folders.items(), key=lambda kv: kv[1]['bytes'], reverse=True)
    ]
    return {
        'path': media_root,
        'files': total_files,
        'size_mb': _bytes_to_mb(total_bytes),
        'folders': folder_summary,
    }


def _collect_database_metrics():
    """Inspect active DB connection speed, size, connection pool limits, and largest tables."""
    vendor = connection.vendor
    db_metrics = {
        'vendor': vendor,
        'ping_ms': None,
        'version': None,
        'size_bytes': None,
        'size_mb': None,
        'limit_mb': _get_optional_env_float('DB_STORAGE_LIMIT_MB'),
        'used_pct': None,
        'active_connections': None,
        'total_connections': None,
        'max_connections': None,
        'top_tables': [],
    }

    t0 = time.perf_counter()
    with connection.cursor() as cur:
        cur.execute('SELECT 1')
        cur.fetchone()
    db_metrics['ping_ms'] = round((time.perf_counter() - t0) * 1000, 2)

    if vendor == 'postgresql':
        with connection.cursor() as cur:
            try:
                cur.execute('SELECT version()')
                row = cur.fetchone()
                if row and row[0]:
                    # Keep concise engine/version string (e.g. PostgreSQL 16.4)
                    db_metrics['version'] = ' '.join(str(row[0]).split()[:2])
            except Exception:
                pass

            try:
                cur.execute('SELECT pg_database_size(current_database())')
                row = cur.fetchone()
                if row and row[0] is not None:
                    size_bytes = int(row[0])
                    db_metrics['size_bytes'] = size_bytes
                    db_metrics['size_mb'] = _bytes_to_mb(size_bytes)
            except Exception:
                pass

            try:
                cur.execute('SHOW max_connections')
                row = cur.fetchone()
                if row and row[0]:
                    db_metrics['max_connections'] = int(row[0])
            except Exception:
                pass

            try:
                cur.execute(
                    "SELECT count(*), count(*) FILTER (WHERE state = 'active') "
                    "FROM pg_stat_activity WHERE datname = current_database()"
                )
                row = cur.fetchone()
                if row:
                    db_metrics['total_connections'] = int(row[0])
                    db_metrics['active_connections'] = int(row[1])
            except Exception:
                pass

            try:
                cur.execute(
                    "SELECT relname, n_live_tup, pg_total_relation_size(relid) "
                    "FROM pg_stat_user_tables "
                    "ORDER BY pg_total_relation_size(relid) DESC "
                    "LIMIT 10"
                )
                for relname, live_rows, total_bytes in cur.fetchall():
                    db_metrics['top_tables'].append({
                        'table': relname,
                        'rows': int(live_rows or 0),
                        'size_mb': _bytes_to_mb(int(total_bytes or 0)),
                        'size_kb': round(int(total_bytes or 0) / 1024, 1),
                    })
            except Exception:
                pass
    elif vendor == 'sqlite':
        db_name = str(settings.DATABASES['default'].get('NAME') or '')
        db_metrics['version'] = 'SQLite (Local)'
        if db_name and os.path.isfile(db_name):
            size_bytes = os.path.getsize(db_name)
            db_metrics['size_bytes'] = size_bytes
            db_metrics['size_mb'] = _bytes_to_mb(size_bytes)

    if db_metrics['size_mb'] is not None and db_metrics['limit_mb']:
        db_metrics['used_pct'] = round((db_metrics['size_mb'] / db_metrics['limit_mb']) * 100, 1)

    return db_metrics


def collect_server_health():
    """Gather server speed, Railway container capacity, PostgreSQL size, and media storage stats."""
    req_start = time.perf_counter()
    now = timezone.now()

    from users.models import User, Notification
    from profiles.models import Profile, UserPhoto, StoredMedia
    from matches.models import Swipe, Match
    from chat.models import ChatMessage, Call
    from payments.models import PaymentRequest
    from reports.models import Report

    db_metrics = _collect_database_metrics()
    media_disk = _collect_media_disk_stats()

    stored_agg = StoredMedia.objects.aggregate(
        total_bytes=Sum(Length('data')),
        total_count=Count('id'),
    )
    stored_bytes = int(stored_agg.get('total_bytes') or 0)
    stored_count = int(stored_agg.get('total_count') or 0)

    # Disk space on container filesystem
    disk_path = str(getattr(settings, 'BASE_DIR', os.getcwd()))
    try:
        du = shutil.disk_usage(disk_path)
        disk_stats = {
            'total_gb': _bytes_to_gb(du.total),
            'used_gb': _bytes_to_gb(du.used),
            'free_gb': _bytes_to_gb(du.free),
            'used_pct': round((du.used / du.total) * 100, 1) if du.total else None,
        }
    except Exception:
        disk_stats = {'total_gb': None, 'used_gb': None, 'free_gb': None, 'used_pct': None}

    # Container / OS memory & CPU
    mem_used_bytes, mem_limit_bytes, mem_source = _read_cgroup_memory()
    rss_bytes = _read_process_rss_bytes()
    env_ram_limit_mb = _get_optional_env_float('SERVER_RAM_LIMIT_MB')
    mem_used_mb = _bytes_to_mb(mem_used_bytes) if mem_used_bytes is not None else _bytes_to_mb(rss_bytes)
    mem_limit_mb = env_ram_limit_mb or _bytes_to_mb(mem_limit_bytes)
    mem_used_pct = (
        round((mem_used_mb / mem_limit_mb) * 100, 1)
        if (mem_used_mb is not None and mem_limit_mb)
        else None
    )

    try:
        load_avg = [round(v, 2) for v in os.getloadavg()] if hasattr(os, 'getloadavg') else None
    except Exception:
        load_avg = None

    # Traffic & active user load
    traffic = {
        'active_5m': User.objects.filter(last_activity__gte=now - timedelta(minutes=5)).count(),
        'active_1h': User.objects.filter(last_activity__gte=now - timedelta(hours=1)).count(),
        'active_24h': User.objects.filter(last_activity__gte=now - timedelta(hours=24)).count(),
        'swipes_24h': Swipe.objects.filter(timestamp__gte=now - timedelta(hours=24)).count(),
        'messages_24h': ChatMessage.objects.filter(timestamp__gte=now - timedelta(hours=24)).count(),
    }

    counts = {
        'users': User.objects.count(),
        'profiles': Profile.objects.count(),
        'photos': UserPhoto.objects.count(),
        'stored_media': stored_count,
        'swipes': Swipe.objects.count(),
        'matches': Match.objects.count(),
        'chat_messages': ChatMessage.objects.count(),
        'calls': Call.objects.count(),
        'notifications': Notification.objects.count(),
        'payments': PaymentRequest.objects.count(),
        'reports': Report.objects.count(),
    }

    railway = {
        'is_railway': bool(os.environ.get('RAILWAY_ENVIRONMENT') or os.environ.get('RAILWAY_SERVICE_ID')),
        'service_name': os.environ.get('RAILWAY_SERVICE_NAME') or 'twingle-backend',
        'environment_name': os.environ.get('RAILWAY_ENVIRONMENT_NAME') or ('production' if not settings.DEBUG else 'local'),
        'region': os.environ.get('RAILWAY_REGION') or None,
        'replica_id': os.environ.get('RAILWAY_REPLICA_ID') or None,
        'commit_sha': (os.environ.get('RAILWAY_GIT_COMMIT_SHA') or '')[:7] or None,
        'public_domain': os.environ.get('RAILWAY_PUBLIC_DOMAIN') or None,
    }

    redis_configured = bool(os.environ.get('REDIS_URL'))
    channel_backend = (
        settings.CHANNEL_LAYERS.get('default', {}).get('BACKEND', '')
        if hasattr(settings, 'CHANNEL_LAYERS')
        else ''
    )

    uptime_seconds = int(time.monotonic() - PROCESS_START_MONOTONIC)

    compute_ms = round((time.perf_counter() - req_start) * 1000, 2)

    return {
        'checked_at': now.isoformat(),
        'speed': {
            'api_compute_ms': compute_ms,
            'db_ping_ms': db_metrics['ping_ms'],
        },
        'railway': railway,
        'runtime': {
            'python_version': platform.python_version(),
            'django_version': django.get_version(),
            'debug': bool(settings.DEBUG),
            'timezone': str(getattr(settings, 'TIME_ZONE', 'UTC')),
            'uptime_seconds': uptime_seconds,
            'started_at': PROCESS_STARTED_AT.isoformat(),
            'redis_configured': redis_configured,
            'channel_layer': channel_backend.split('.')[-1] if channel_backend else 'Unknown',
        },
        'resources': {
            'cpu_cores': os.cpu_count(),
            'cpu_quota_vcpus': _read_cgroup_cpu_vcpus(),
            'load_avg': load_avg,
            'memory_used_mb': mem_used_mb,
            'memory_limit_mb': mem_limit_mb,
            'memory_used_pct': mem_used_pct,
            'process_rss_mb': _bytes_to_mb(rss_bytes),
            'memory_source': mem_source,
            'disk': disk_stats,
        },
        'database': db_metrics,
        'storage': {
            'media_disk': media_disk,
            'stored_media_db': {
                'files': stored_count,
                'size_mb': _bytes_to_mb(stored_bytes),
            },
        },
        'traffic': traffic,
        'record_counts': counts,
    }
