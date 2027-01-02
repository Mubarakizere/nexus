import { ErrorLanding } from '@/components/error-landing';

export default function ForbiddenPage() {
  return (
    <ErrorLanding
      code="403"
      badge="ACCESS DENIED"
      title="You don't have permission"
      description="Your staff role does not have access to this module or action. Contact your NEXUS Administrator if you need permissions updated."
      tone="rose"
      primaryAction={{ label: 'Return to Dashboard', href: '/dashboard' }}
    />
  );
}
