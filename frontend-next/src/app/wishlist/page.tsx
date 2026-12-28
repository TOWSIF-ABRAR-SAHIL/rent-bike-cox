import PageErrorBoundary from '@/components/PageErrorBoundary';
import WishlistView from '@/views/Wishlist';

export default function WishlistPage() {
  return (
    <PageErrorBoundary>
      <WishlistView />
    </PageErrorBoundary>
  );
}
