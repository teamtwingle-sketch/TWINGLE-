import 'package:flutter/material.dart';
import 'package:flutter_card_swiper/flutter_card_swiper.dart';
import 'package:dio/dio.dart';
import '../../api/client.dart';
import '../../models/user.dart';
import '../../utils/app_colors.dart';
import '../../widgets/swipe_card.dart';

class HubScreen extends StatefulWidget {
  const HubScreen({super.key});

  @override
  State<HubScreen> createState() => _HubScreenState();
}

class _HubScreenState extends State<HubScreen> {
  final CardSwiperController controller = CardSwiperController();
  final ApiClient _client = ApiClient();

  List<User> users = [];
  bool isLoading = true;
  bool isPremium = false;
  bool limitReached = false;
  bool limitBannerDismissed = false;
  String genderFilter = 'all';

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    try {
      final profileRes = await _client.dio.get('/profile/');
      final data = profileRes.data;
      if (data is Map) {
        isPremium = data['is_premium'] == true;
        limitReached = data['swipe_limit_reached'] == true;
      }
    } catch (_) {}
    if (!limitReached) {
      await fetchExplore('all');
    } else if (mounted) {
      setState(() => isLoading = false);
    }
  }

  Future<void> fetchExplore(String filter) async {
    if (mounted) {
      setState(() => isLoading = true);
    }
    try {
      final res = await _client.dio.get('/explore/?gender=$filter');
      final headerVal = res.headers.value('x-swipe-limit-reached');
      final List<dynamic> data = res.data is List ? res.data : [];
      if (mounted) {
        setState(() {
          limitReached = headerVal == 'true';
          users = data.map((json) => User.fromJson(json)).toList();
          isLoading = false;
        });
      }
    } on DioException catch (e) {
      if (mounted) {
        setState(() => isLoading = false);
        if (e.response?.statusCode == 403) {
          _showUpgradePrompt(filter == 'female' ? 'Female' : 'Male');
        }
      }
    } catch (_) {
      if (mounted) setState(() => isLoading = false);
    }
  }

  void _onSelectFilter(String filter) {
    if (filter != 'all' && !isPremium) {
      _showUpgradePrompt(filter == 'female' ? 'Female' : 'Male');
      return;
    }
    setState(() => genderFilter = filter);
    fetchExplore(filter);
  }

  void _showUpgradePrompt(String label) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('$label Filter Locked'),
        content: const Text(
          'Upgrade to a Premium subscription to unlock Female & Male filters in Explore.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('OK'),
          ),
        ],
      ),
    );
  }

  Future<bool> _onSwipe(
    int previousIndex,
    int? currentIndex,
    CardSwiperDirection direction,
  ) async {
    final target = users[previousIndex];
    final action = direction == CardSwiperDirection.right ? 'like' : 'dislike';
    try {
      final res = await _client.dio.post('/swipe/', data: {
        'target_id': target.id,
        'action': action,
      });
      if (res.data is Map && res.data['limit_reached'] == true && mounted) {
        setState(() {
          limitReached = true;
          limitBannerDismissed = false;
        });
      }
    } on DioException catch (e) {
      if (e.response?.statusCode == 403 && mounted) {
        setState(() {
          limitReached = true;
          limitBannerDismissed = false;
        });
        return false;
      }
    } catch (_) {}
    return true;
  }

  Widget _buildFilterChip(String key, String label, {bool locked = false}) {
    final active = genderFilter == key;
    final isGender = key == 'female' || key == 'male';
    return GestureDetector(
      onTap: () => _onSelectFilter(key),
      child: Container(
        constraints: BoxConstraints(minWidth: isGender ? 92 : 68),
        padding: EdgeInsets.symmetric(horizontal: isGender ? 18 : 14, vertical: 9),
        decoration: BoxDecoration(
          color: active ? Colors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            if (locked) ...[
              const Icon(Icons.lock, size: 14, color: Colors.pink),
              const SizedBox(width: 5),
            ],
            Text(
              label,
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.bold,
                color: active ? Colors.black : Colors.grey[600],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFilterBar() {
    return Padding(
      padding: const EdgeInsets.only(top: 10, bottom: 6),
      child: Center(
        child: Container(
          padding: const EdgeInsets.all(5),
          decoration: BoxDecoration(
            color: Colors.grey[200],
            borderRadius: BorderRadius.circular(18),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              _buildFilterChip('all', 'All'),
              _buildFilterChip('female', 'Female', locked: !isPremium),
              _buildFilterChip('male', 'Male', locked: !isPremium),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Explore All'),
        centerTitle: false,
        actions: [
          IconButton(
            icon: const Icon(Icons.shuffle),
            onPressed: () => fetchExplore(genderFilter),
          ),
        ],
      ),
      body: isLoading
          ? const Center(child: CircularProgressIndicator())
          : limitReached && !limitBannerDismissed
              ? Center(
                  child: Stack(
                    children: [
                      Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const SizedBox(height: 16),
                            const Icon(Icons.favorite, size: 56, color: Colors.pink),
                            const SizedBox(height: 16),
                            const Text(
                              'Out of Swipes!',
                              style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
                            ),
                            const SizedBox(height: 8),
                            const Text(
                              'You have reached your daily limit of 6 free swipes.',
                              textAlign: TextAlign.center,
                              style: TextStyle(fontSize: 15, color: Colors.black54),
                            ),
                            const SizedBox(height: 20),
                            OutlinedButton(
                              onPressed: () => setState(() => limitBannerDismissed = true),
                              child: const Text('Close'),
                            ),
                          ],
                        ),
                      ),
                      Positioned(
                        top: 0,
                        right: 0,
                        child: IconButton(
                          icon: const Icon(Icons.close),
                          tooltip: 'Close',
                          onPressed: () => setState(() => limitBannerDismissed = true),
                        ),
                      ),
                    ],
                  ),
                )
              : limitReached
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.pause_circle_outline, size: 56, color: Colors.grey),
                            const SizedBox(height: 12),
                            const Text(
                              'Daily swipe limit reached (6/6).',
                              textAlign: TextAlign.center,
                              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                            ),
                            const SizedBox(height: 8),
                            TextButton(
                              onPressed: () => setState(() => limitBannerDismissed = false),
                              child: const Text('View Upgrade Info'),
                            ),
                          ],
                        ),
                      ),
                    )
              : users.isEmpty
                  ? Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Spacer(),
                        const Icon(Icons.people_outline, size: 64, color: Colors.grey),
                        const SizedBox(height: 12),
                        const Text('No more profiles to explore.'),
                        TextButton(
                          onPressed: () => fetchExplore(genderFilter),
                          child: const Text('Refresh'),
                        ),
                        const Spacer(),
                        _buildFilterBar(),
                        const SizedBox(height: 16),
                      ],
                    )
                  : Column(
                      children: [
                        Expanded(
                          child: CardSwiper(
                            controller: controller,
                            cardsCount: users.length,
                            onSwipe: _onSwipe,
                            cardBuilder: (context, index, _, __) => SwipeCard(user: users[index]),
                          ),
                        ),
                        _buildFilterBar(),
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 16),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                            children: [
                              FloatingActionButton(
                                heroTag: 'explore_dislike',
                                onPressed: () => controller.swipe(CardSwiperDirection.left),
                                backgroundColor: Colors.white,
                                child: const Icon(Icons.close, color: Colors.red),
                              ),
                              FloatingActionButton(
                                heroTag: 'explore_like',
                                onPressed: () => controller.swipe(CardSwiperDirection.right),
                                backgroundColor: Colors.white,
                                child: Icon(Icons.favorite, color: AppColors.primary),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
    );
  }
}
