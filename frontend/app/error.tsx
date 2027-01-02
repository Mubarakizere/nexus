'use client';

import { useEffect } from 'react';
import { ErrorLanding } from '@/components/error-landing';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('NEXUS application error:', error);
  }, [error]);

  return (
    <ErrorLanding
      code="500"
      badge="INTERNAL SERVER ERROR"
      title="Unexpected Application Error"
      description="An unexpected error occurred while loading this page. You can try again or return to the dashboard."
      tone="rose"
      detail={error?.digest ? `Reference ID: ${error.digest}` : undefined}
      primaryAction={{ label: 'Try Again', onClick: () => reset() }}
    />
  );
}
