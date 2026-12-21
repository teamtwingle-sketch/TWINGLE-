import { Brand } from './Brand';

export default function PageLoader() {
    return (
        <div className="fixed inset-0 flex items-center justify-center bg-paper z-50" role="status">
            <span className="animate-pulse"><Brand /></span>
            <span className="sr-only">Loading Twingle</span>
        </div>
    );
}
