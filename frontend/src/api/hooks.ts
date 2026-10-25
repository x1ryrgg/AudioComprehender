import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { CallDetail, CallFilters, CallListItem, Consultant, Stats } from './types';

type Params = Record<string, string | number | undefined | null>;

function cleanParams(params: Params): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''),
  ) as Record<string, string | number>;
}

const isActive = (status?: string) => status === 'pending' || status === 'processing';

export function useCalls(filters: CallFilters = {}) {
  return useQuery({
    queryKey: ['calls', 'list', filters],
    queryFn: async () => (await api.get<CallListItem[]>('/calls/', { params: cleanParams(filters) })).data,
    // пока есть звонки в обработке, список обновляется сам
    refetchInterval: (query) => (query.state.data?.some((call) => isActive(call.status)) ? 5000 : false),
  });
}

export function useCall(id?: string) {
  return useQuery({
    queryKey: ['calls', 'detail', id],
    enabled: Boolean(id),
    queryFn: async () => (await api.get<CallDetail>(`/calls/${id}/`)).data,
    refetchInterval: (query) => (isActive(query.state.data?.status) ? 4000 : false),
  });
}

export function useStats(filters: CallFilters = {}) {
  return useQuery({
    queryKey: ['stats', filters],
    queryFn: async () => (await api.get<Stats>('/stats/', { params: cleanParams(filters) })).data,
  });
}

export function useConsultants(enabled = true) {
  return useQuery({
    queryKey: ['consultants'],
    enabled,
    queryFn: async () => (await api.get<Consultant[]>('/consultants/')).data,
  });
}

function invalidateCalls(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ['calls'] });
  queryClient.invalidateQueries({ queryKey: ['stats'] });
  queryClient.invalidateQueries({ queryKey: ['consultants'] });
}

export interface UploadPayload {
  file: File;
  consultant?: number;
  called_at?: string;
}

export function useUploadCall() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: UploadPayload) => {
      const form = new FormData();
      form.append('audio_file', payload.file);
      if (payload.consultant) form.append('consultant', String(payload.consultant));
      if (payload.called_at) form.append('called_at', payload.called_at);
      return (await api.post('/calls/', form)).data;
    },
    onSuccess: () => invalidateCalls(queryClient),
  });
}

export function useRetryCall() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => (await api.post<CallListItem>(`/calls/${id}/retry/`)).data,
    onSuccess: () => invalidateCalls(queryClient),
  });
}

export function useDeleteCall() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/calls/${id}/`);
    },
    onSuccess: () => invalidateCalls(queryClient),
  });
}
