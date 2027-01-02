import { ErrorLanding } from '@/components/error-landing';

export default function NotFoundPage() {
  return (
    <ErrorLanding
      code="404"
      badge="PAGE NOT FOUND"
      title="We couldn't find that page"
      description="The page or record you requested may have been moved, renamed, or does not exist on NEXUS Frame Management."
      tone="teal"
      primaryAction={{ label: 'Back to Home', href: '/' }}
    />
  );
}
