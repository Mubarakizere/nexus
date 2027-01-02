import { ErrorLanding } from '@/components/error-landing';

export default function UnauthorizedPage() {
  return (
    <ErrorLanding
      code="401"
      badge="SESSION EXPIRED"
      title="Sign in required"
      description="Your session has expired or you are not signed in. Please log in to continue accessing NEXUS ERP."
      tone="amber"
      primaryAction={{ label: 'Sign In to ERP', href: '/login' }}
    />
  );
}
