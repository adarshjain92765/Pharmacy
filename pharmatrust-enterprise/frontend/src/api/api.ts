import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { RootState } from '../store';

const BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

export const api = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({
    baseUrl: BASE_URL,
    prepareHeaders: (headers, { getState }) => {
      const token = (getState() as RootState).auth.token;
      if (token) headers.set('Authorization', `Bearer ${token}`);
      return headers;
    },
  }),
  tagTypes: ['Batch', 'Complaint', 'Notification'],
  endpoints: (b) => ({
    // Auth
    login:    b.mutation({ query: (body) => ({ url: '/auth/login',    method: 'POST', body }) }),
    register: b.mutation({ query: (body) => ({ url: '/auth/register', method: 'POST', body }) }),
    getMe:    b.query({ query: () => '/auth/me' }),

    // Batches
    getBatches:     b.query({ query: () => '/batches', providesTags: ['Batch'] }),
    registerBatch:  b.mutation({ query: (body) => ({ url: '/batches', method: 'POST', body }), invalidatesTags: ['Batch'] }),
    getBatch:       b.query({ query: (num) => `/batches/${num}`, providesTags: ['Batch'] }),
    transferBatch:  b.mutation({ query: ({ batchNumber, ...body }) => ({ url: `/batches/${batchNumber}/transfer`, method: 'POST', body }), invalidatesTags: ['Batch'] }),
    confirmReceipt: b.mutation({ query: (batchNumber) => ({ url: `/batches/${batchNumber}/confirm-receipt`, method: 'POST' }), invalidatesTags: ['Batch'] }),

    // QR
    generateMasterQr: b.mutation({ query: (body) => ({ url: '/qr/generate-master', method: 'POST', body }) }),
    splitQr:          b.mutation({ query: (body) => ({ url: '/qr/split', method: 'POST', body }) }),
    scanQr:           b.mutation({ query: (body) => ({ url: '/qr/scan', method: 'POST', body }) }),
    getLineage:       b.query({ query: (token) => `/qr/${token}/lineage` }),

    // Complaints
    getComplaints:       b.query({ query: () => '/complaints', providesTags: ['Complaint'] }),
    submitComplaint:     b.mutation({ query: (body) => ({ url: '/complaints', method: 'POST', body }), invalidatesTags: ['Complaint'] }),
    acknowledgeComplaint: b.mutation({ query: (id) => ({ url: `/complaints/${id}/acknowledge`, method: 'PUT' }) }),
    resolveComplaint:    b.mutation({ query: ({ id, note }) => ({ url: `/complaints/${id}/resolve`, method: 'PUT', body: { note } }) }),

    // AI
    analyzeComposition: b.mutation({ query: (body) => ({ url: '/ai/analyze-composition', method: 'POST', body }) }),

    // Analytics
    getAnalytics: b.query({ query: () => '/analytics/summary' }),
  }),
});

export const {
  useLoginMutation, useRegisterMutation, useGetMeQuery,
  useGetBatchesQuery, useRegisterBatchMutation, useGetBatchQuery,
  useTransferBatchMutation, useConfirmReceiptMutation,
  useGenerateMasterQrMutation, useSplitQrMutation, useScanQrMutation, useGetLineageQuery,
  useGetComplaintsQuery, useSubmitComplaintMutation,
  useAcknowledgeComplaintMutation, useResolveComplaintMutation,
  useAnalyzeCompositionMutation,
  useGetAnalyticsQuery,
} = api;
