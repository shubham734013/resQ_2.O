import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight } from 'lucide-react';
import { EMERGENCY_SITUATIONS } from '../../data/emergencySituations';
import { useHospitalProfile } from '../../hooks/useHospitalManagement';
import { hospitalApi } from '../../services/hospitalApi';
import { mapsApi } from '../../services/mapsApi';
import type { HospitalEmergency } from '../../types/hospitalManagement';
import type { FacilityMapItem } from '../../types/maps';

const activeEmergency = (emergency: HospitalEmergency) =>
  emergency.status !== 'RESOLVED' && emergency.status !== 'CANCELLED';

const conditionForEmergency = (emergency?: HospitalEmergency) =>
  emergency
    ? EMERGENCY_SITUATIONS.find((situation) => situation.id === emergency.category)
      ?? EMERGENCY_SITUATIONS.find((situation) => situation.label.toLowerCase() === emergency.situationType.toLowerCase())
    : undefined;

const capabilityMatch = (hospital: FacilityMapItem, preferredCapabilities: string[]) =>
  preferredCapabilities.find((preferred) =>
    [...hospital.capabilities, ...hospital.services].some((capability) =>
      capability.toLowerCase().includes(preferred.toLowerCase()),
    ),
  );

export const HospitalTransfersPage = () => {
  const qc = useQueryClient();
  const profile = useHospitalProfile();
  const [emergencyRequestId, setEmergencyRequestId] = useState('');
  const [receivingHospitalId, setReceivingHospitalId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [reason, setReason] = useState('');

  const emergencies = useQuery({
    queryKey: ['hospital', 'transfer-emergencies'],
    queryFn: () => hospitalApi.getEmergencies({ page: 1, limit: 50 }),
  });
  const transfers = useQuery({ queryKey: ['hospital', 'transfers'], queryFn: hospitalApi.listTransfers });
  const latitude = profile.data?.latitude;
  const longitude = profile.data?.longitude;
  const hasCoordinates = Number.isFinite(latitude) && Number.isFinite(longitude);
  const nearbyHospitals = useQuery({
    queryKey: ['hospital', 'transfer-targets', latitude ?? null, longitude ?? null],
    queryFn: () => {
      if (latitude === undefined || longitude === undefined) {
        throw new Error('Hospital location is required to find receiving hospitals.');
      }
      return mapsApi.nearbyFacilities(latitude, longitude, { radius: 50000, page: 1, limit: 50 });
    },
    enabled: hasCoordinates,
    staleTime: 60_000,
  });

  const activeEmergencies = (emergencies.data?.items ?? []).filter(activeEmergency);
  const selectedEmergency = activeEmergencies.find((emergency) => emergency.id === emergencyRequestId);
  const selectedCondition = conditionForEmergency(selectedEmergency);
  const preferredCapabilities = selectedCondition?.recommendedCapabilities ?? [];
  const eligibleHospitals = (nearbyHospitals.data?.items ?? [])
    .filter((hospital) =>
      hospital.id !== profile.data?.id
      && hospital.accountStatus === 'ACTIVE'
      && hospital.verificationStatus === 'VERIFIED'
      && hospital.emergencyAvailability !== 'UNAVAILABLE',
    )
    .map((hospital) => ({
      hospital,
      matchedCapability: capabilityMatch(hospital, preferredCapabilities),
    }))
    .sort((a, b) =>
      Number(Boolean(b.matchedCapability)) - Number(Boolean(a.matchedCapability))
      || Number(b.hospital.emergencyAvailability === 'AVAILABLE') - Number(a.hospital.emergencyAvailability === 'AVAILABLE')
      || a.hospital.distanceMeters - b.hospital.distanceMeters,
    );

  const createMutation = useMutation({
    mutationFn: () =>
      hospitalApi.createTransfer({
        receivingHospitalId: receivingHospitalId.trim(),
        emergencyRequestId,
        patientName: patientName.trim(),
        reason: reason.trim(),
        requiredCapabilities: preferredCapabilities,
      }),
    onSuccess: async () => {
      setEmergencyRequestId('');
      setReceivingHospitalId('');
      setPatientName('');
      setReason('');
      await qc.invalidateQueries({ queryKey: ['hospital', 'transfers'] });
    },
  });

  const respondMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) => hospitalApi.respondTransfer(id, { action }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['hospital', 'transfers'] });
    },
  });

  return (
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6 font-sans">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <ArrowLeftRight className="h-3.5 w-3.5" />
          <span>Inter-Hospital Coordination</span>
        </div>
        <h1 className="text-2xl font-light text-zinc-100">Inter-Hospital Transfers</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!emergencyRequestId || !receivingHospitalId || !selectedEmergency) return;
          createMutation.mutate();
        }}
        className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 space-y-4"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="transfer-emergency" className="text-xs font-medium text-zinc-400">Emergency case / condition</label>
            <select
              id="transfer-emergency"
              required
              value={emergencyRequestId}
              onChange={(e) => {
                const nextId = e.target.value;
                const emergency = activeEmergencies.find((item) => item.id === nextId);
                setEmergencyRequestId(nextId);
                setReceivingHospitalId('');
                setPatientName(emergency?.patientName?.trim() || emergency?.requestCode || '');
              }}
              className="input-dark h-11 w-full px-3 text-sm"
            >
              <option value="">Select an active emergency</option>
              {activeEmergencies.map((emergency) => (
                <option key={emergency.id} value={emergency.id}>
                  {emergency.requestCode} — {emergency.situationType}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="transfer-hospital" className="text-xs font-medium text-zinc-400">Receiving hospital</label>
            <select
              id="transfer-hospital"
              required
              value={receivingHospitalId}
              onChange={(e) => setReceivingHospitalId(e.target.value)}
              disabled={!emergencyRequestId || nearbyHospitals.isLoading || !hasCoordinates}
              className="input-dark h-11 w-full px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">
                {nearbyHospitals.isLoading ? 'Loading nearby hospitals…' : 'Select a receiving hospital'}
              </option>
              {eligibleHospitals.map(({ hospital, matchedCapability }) => {
                const distance = `${(hospital.distanceMeters / 1000).toFixed(1)} km`;
                const match = matchedCapability
                  ? `Recommended: ${matchedCapability}`
                  : 'No listed specialty match';
                return (
                  <option key={hospital.id} value={hospital.id}>
                    {hospital.name} — {match} — {distance}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="transfer-patient" className="text-xs font-medium text-zinc-400">Patient name / temporary ID</label>
            <input id="transfer-patient" required type="text" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="transfer-reason" className="text-xs font-medium text-zinc-400">Clinical transfer reason</label>
            <input id="transfer-reason" required type="text" value={reason} onChange={(e) => setReason(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </div>
        </div>
        {selectedCondition && (
          <p className="text-xs text-zinc-400">
            Hospital suggestions prioritize {selectedCondition.label} capabilities. You may still choose another available hospital.
          </p>
        )}
        {selectedEmergency && !selectedCondition && (
          <p className="text-xs text-zinc-400">
            No specialty mapping is available for {selectedEmergency.situationType}; hospitals are ordered by availability and distance.
          </p>
        )}
        {emergencies.isLoading && <p className="text-xs text-zinc-400">Loading active emergency cases…</p>}
        {!emergencies.isLoading && !emergencies.isError && activeEmergencies.length === 0 && (
          <p className="text-xs text-amber-300">There are no active emergency cases to transfer.</p>
        )}
        {!hasCoordinates && (
          <p role="alert" className="text-xs text-amber-300">
            Add your hospital location in settings to load nearby receiving hospitals.
          </p>
        )}
        {nearbyHospitals.isError && (
          <p role="alert" className="text-xs text-rose-300">
            {nearbyHospitals.error instanceof Error ? nearbyHospitals.error.message : 'Could not load nearby hospitals.'}
          </p>
        )}
        {emergencies.isError && (
          <p role="alert" className="text-xs text-rose-300">
            {emergencies.error instanceof Error ? emergencies.error.message : 'Could not load active emergency cases.'}
          </p>
        )}
        {emergencyRequestId && !nearbyHospitals.isLoading && !nearbyHospitals.isError && eligibleHospitals.length === 0 && (
          <p className="text-xs text-amber-300">No eligible receiving hospitals were found within 50 km.</p>
        )}
        {createMutation.isError && (
          <p role="alert" className="text-xs text-rose-300">
            {createMutation.error instanceof Error ? createMutation.error.message : 'Could not submit the transfer request.'}
          </p>
        )}
        <button type="submit" disabled={createMutation.isPending || !receivingHospitalId} className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50">
          Request Transfer
        </button>
      </form>

      {transfers.isError && (
        <p role="alert" className="text-xs text-rose-300">
          {transfers.error instanceof Error ? transfers.error.message : 'Could not load transfer requests.'}
        </p>
      )}
      <div className="space-y-3">
        {(transfers.data?.items ?? []).map((t, idx) => (
          <div key={String(t._id ?? idx)} className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-white">{String(t.patientName)} — {String(t.status)}</p>
              <p className="text-xs text-zinc-400">{String(t.reason)}</p>
              {Array.isArray(t.requiredCapabilities) && t.requiredCapabilities.length > 0 && (
                <p className="mt-1 text-xs text-rose-300">
                  Requested capabilities: {t.requiredCapabilities.map(String).join(', ')}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              {t.status === 'REQUESTED' && (
                <button type="button" onClick={() => respondMutation.mutate({ id: String(t._id), action: 'ACKNOWLEDGE' })} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
                  Acknowledge
                </button>
              )}
              {t.status !== 'HANDOVER_CONFIRMED' && t.status !== 'CANCELLED' && t.status !== 'REJECTED' && (
                <button type="button" onClick={() => respondMutation.mutate({ id: String(t._id), action: 'HANDOVER_CONFIRMED' })} className="px-3 py-1.5 rounded-xl border border-white/15 bg-white/[0.05] text-zinc-200 text-xs font-semibold">
                  Confirm Handover
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
