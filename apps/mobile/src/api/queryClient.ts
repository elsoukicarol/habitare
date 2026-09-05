import { QueryClient } from '@tanstack/react-query';

import { isApiError } from './errors';

/**
 * Shared across the app so code outside the React tree (the auth deep-link
 * intake in `@/navigation/authLinks`, for example) can drop cached data when
 * the session changes.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // 4xx responses are deterministic — retrying only delays the error UI.
      // Network drops and 5xx are transient, so give them two more attempts.
      retry: (failureCount, error) => {
        if (isApiError(error) && !error.isNetwork && !error.isServer) return false;
        return failureCount < 2;
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
  },
});
