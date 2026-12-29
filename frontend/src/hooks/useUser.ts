import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { userApi, type SavedFacility } from '../services/userApi';
import { emergencyApi } from '../services/emergencyApi';
import { clearCachedUserRecord } from '../services/userOfflineStore';

export const userKeys = {
  profile: ['user', 'profile'] as const,
  savedFacilities: ['user', 'saved-facilities'] as const,
  emergencies: (p: Record<string, unknown>) => ['user', 'emergencies', p] as const,
};

export const useUserProfile = () =>
  useQuery({ queryKey: userKeys.profile, queryFn: userApi.profile, staleTime: 60_000 });

export const useUpdateUserProfile = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: userApi.updateProfile,
    onSuccess: (data) => {
      qc.setQueryData(userKeys.profile, data);
    },
  });
};

export const useSavedFacilities = () =>
  useQuery({ queryKey: userKeys.savedFacilities, queryFn: userApi.savedFacilities, staleTime: 60_000 });

export const useSaveFacility = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: userApi.saveFacility,
    onMutate: async (facilityId: string) => {
      await qc.cancelQueries({ queryKey: userKeys.savedFacilities });
      const previous = qc.getQueryData<{ items: SavedFacility[] }>(userKeys.savedFacilities);
      if (previous && !previous.items.some((f) => f.id === facilityId)) {
        qc.setQueryData<{ items: SavedFacility[] }>(userKeys.savedFacilities, {
          items: [
            ...previous.items,
            {
              id: facilityId,
              name: 'Saved Hospital',
              hospitalType: '',
              services: [],
              capabilities: [],
              emergencyAvailability: 'AVAILABLE',
              phone: '',
              updatedAt: new Date().toISOString(),
            },
          ],
        });
      }
      return { previous };
    },
    onError: (_err, _facilityId, context) => {
      if (context?.previous) {
        qc.setQueryData(userKeys.savedFacilities, context.previous);
      }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: userKeys.savedFacilities });
    },
  });
};

export const useRemoveSavedFacility = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: userApi.removeSavedFacility,
    onMutate: async (facilityId: string) => {
      await qc.cancelQueries({ queryKey: userKeys.savedFacilities });
      const previous = qc.getQueryData<{ items: SavedFacility[] }>(userKeys.savedFacilities);
      if (previous) {
        qc.setQueryData<{ items: SavedFacility[] }>(userKeys.savedFacilities, {
          items: previous.items.filter((f) => f.id !== facilityId),
        });
      }
      return { previous };
    },
    onError: (_err, _facilityId, context) => {
      if (context?.previous) {
        qc.setQueryData(userKeys.savedFacilities, context.previous);
      }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: userKeys.savedFacilities });
    },
  });
};

export const useUserEmergencies = (params: Record<string, unknown> = {}) =>
  useQuery({
    queryKey: userKeys.emergencies(params),
    queryFn: () => emergencyApi.list(params),
    refetchInterval: 15_000,
    staleTime: 5_000,
  });

export const useCancelEmergency = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => emergencyApi.cancel(id),
    onSuccess: () => {
      void clearCachedUserRecord('active_sos');
      void qc.invalidateQueries({ queryKey: ['user', 'emergencies'] });
      void qc.invalidateQueries({ queryKey: ['emergency-requests'] });
      void qc.invalidateQueries({ queryKey: ['emergency-requests', 'dashboard'] });
    },
  });
};
