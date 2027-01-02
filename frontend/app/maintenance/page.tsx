'use client';

import { ErrorLanding } from '@/components/error-landing';

export default function MaintenancePage() {
  return (
    <ErrorLanding
      code="503"
      badge="SERVICE UNAVAILABLE"
      title="Scheduled Maintenance"
      description="NEXUS Frame Management is temporarily undergoing maintenance or an update. Please try again in a few moments."
      tone="amber"
      primaryAction={{
        label: 'Check Again',
        onClick: () => window.location.reload(),
      }}
    />
  );
}
