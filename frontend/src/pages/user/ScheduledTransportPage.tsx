import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Check, CheckCircle2, MapPin, Search, XCircle } from 'lucide-react';
import { MapView } from '../../components/map/MapView';
import { useLocationState } from '../../hooks/useLocationState';
import { facilityApi } from '../../services/facilityApi';
import { mapsApi } from '../../services/mapsApi';
import { userApi } from '../../services/userApi';
import type { MapMarker } from '../../types/route';

export const ScheduledTransportPage = () => {
  const qc = useQueryClient();
  const { currentLocation } = useLocationState();
  const pickupLookupIdRef = useRef(0);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupCoordinates, setPickupCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [isResolvingPickup, setIsResolvingPickup] = useState(false);
  const [pickupLocationError, setPickupLocationError] = useState<string | null>(null);
  const [destinationHospitalId, setDestinationHospitalId] = useState('');
  const [hospitalSearch, setHospitalSearch] = useState('');
  const [isHospitalSearchOpen, setIsHospitalSearchOpen] = useState(false);
  const [scheduledFor, setScheduledFor] = useState('');
  const [ambulanceType, setAmbulanceType] = useState<'BLS' | 'ALS' | 'WHEELCHAIR_VAN'>('BLS');
  const [accessibilityNeeds, setAccessibilityNeeds] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const hospitals = useQuery({
    queryKey: ['facilities', 'scheduled-transport', currentLocation.latitude, currentLocation.longitude],
    queryFn: () =>
      facilityApi.search({
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        radiusMeters: 100000,
        limit: 100,
      }),
    staleTime: 60_000,
  });
  const availableHospitals = (hospitals.data?.items ?? []).filter((hospital) => hospital.verified && hospital.isOpen);
  const filteredHospitals = availableHospitals.filter((hospital) =>
    hospital.name.toLocaleLowerCase().includes(hospitalSearch.trim().toLocaleLowerCase()),
  );
  const selectedHospital = availableHospitals.find((hospital) => hospital.id === destinationHospitalId);
  const hospitalCoordinates =
    selectedHospital &&
    typeof selectedHospital.latitude === 'number' &&
    typeof selectedHospital.longitude === 'number' &&
    Number.isFinite(selectedHospital.latitude) &&
    selectedHospital.latitude >= -90 &&
    selectedHospital.latitude <= 90 &&
    Number.isFinite(selectedHospital.longitude) &&
    selectedHospital.longitude >= -180 &&
    selectedHospital.longitude <= 180
      ? { latitude: selectedHospital.latitude, longitude: selectedHospital.longitude }
      : null;
  const mapMarkers: MapMarker[] = [
    ...(pickupCoordinates
      ? [{
          id: 'scheduled-pickup',
          latitude: pickupCoordinates.latitude,
          longitude: pickupCoordinates.longitude,
          title: 'Pickup location',
          type: 'USER' as const,
        }]
      : []),
    ...(selectedHospital && hospitalCoordinates
      ? [{
          id: 'scheduled-destination',
          latitude: hospitalCoordinates.latitude,
          longitude: hospitalCoordinates.longitude,
          title: 'Destination hospital',
          type: 'HOSPITAL' as const,
        }]
      : []),
  ];
  const mapCenter = pickupCoordinates
    ?? hospitalCoordinates
    ?? currentLocation;

  const locatePickupAddress = async () => {
    const address = pickupAddress.trim();
    if (!address) return;
    const lookupId = ++pickupLookupIdRef.current;
    setIsResolvingPickup(true);
    setPickupLocationError(null);
    try {
      const place = await mapsApi.geocode(address);
      if (lookupId !== pickupLookupIdRef.current) return;
      setPickupAddress(place.formattedAddress);
      setPickupCoordinates({ latitude: place.latitude, longitude: place.longitude });
    } catch (error) {
      if (lookupId === pickupLookupIdRef.current) {
        setPickupLocationError(error instanceof Error ? error.message : 'We could not find that address.');
      }
    } finally {
      if (lookupId === pickupLookupIdRef.current) setIsResolvingPickup(false);
    }
  };

  const selectPickupOnMap = async (coordinates: { latitude: number; longitude: number }) => {
    const lookupId = ++pickupLookupIdRef.current;
    setPickupCoordinates(coordinates);
    setPickupAddress('');
    setIsResolvingPickup(true);
    setPickupLocationError(null);
    try {
      const place = await mapsApi.reverseGeocode(coordinates.latitude, coordinates.longitude);
      if (lookupId === pickupLookupIdRef.current) setPickupAddress(place.formattedAddress);
    } catch (error) {
      if (lookupId === pickupLookupIdRef.current) {
        setPickupLocationError(error instanceof Error ? error.message : 'We could not find an address for this map pin.');
      }
    } finally {
      if (lookupId === pickupLookupIdRef.current) setIsResolvingPickup(false);
    }
  };

  const transports = useQuery({
    queryKey: ['user', 'scheduled-transports'],
    queryFn: userApi.listScheduledTransports,
  });

  const familyQuery = useQuery({
    queryKey: ['user', 'family'],
    queryFn: userApi.listFamily,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      userApi.createScheduledTransport({
        patientName: patientName.trim(),
        ...(patientPhone.trim() ? { patientPhone: patientPhone.trim() } : {}),
        pickupAddress: pickupAddress.trim(),
        ...(pickupCoordinates
          ? {
              pickupLatitude: pickupCoordinates.latitude,
              pickupLongitude: pickupCoordinates.longitude,
            }
          : {}),
        destinationHospitalId,
        destinationAddress: selectedHospital
          ? [selectedHospital.name, selectedHospital.address].filter(Boolean).join(', ')
          : '',
        scheduledFor: new Date(scheduledFor).toISOString(),
        ambulanceType,
        ...(accessibilityNeeds.trim() ? { accessibilityNeeds: accessibilityNeeds.trim() } : {}),
      }),
    onSuccess: async () => {
      setFeedback('Non-emergency scheduled transport booked.');
      setPatientName('');
      setPickupAddress('');
      setPickupCoordinates(null);
      setPickupLocationError(null);
      setDestinationHospitalId('');
      setHospitalSearch('');
      setScheduledFor('');
      await qc.invalidateQueries({ queryKey: ['user', 'scheduled-transports'] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => userApi.cancelScheduledTransport(id, 'Cancelled by user'),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['user', 'scheduled-transports'] });
    },
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6 font-sans">
      <div>
        <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Schedule Ambulance Transport</h1>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{feedback}</span>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!selectedHospital) {
            setIsHospitalSearchOpen(true);
            return;
          }
          createMutation.mutate();
        }}
        className="w-full min-w-0 space-y-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4 shadow-xl sm:p-6 lg:p-7"
      >
        <div className="border-b border-white/10 pb-4">
          <h2 className="text-sm font-semibold text-zinc-100">Passenger and journey details</h2>
        </div>

        {(familyQuery.data?.items ?? []).length > 0 && (
          <label className="block space-y-1.5 text-xs text-zinc-400">
            <span>Use saved family profile (optional)</span>
            <select
              onChange={(e) => {
                const found = (familyQuery.data?.items ?? []).find((f) => f._id === e.target.value);
                if (found) {
                  setPatientName(found.name);
                  if (found.emergencyContactPhone) setPatientPhone(found.emergencyContactPhone);
                  if (found.accessibilityNeeds) setAccessibilityNeeds(found.accessibilityNeeds);
                }
              }}
              className="input-dark h-11 w-full px-3 text-sm"
            >
              <option value="">Choose a saved family member</option>
              {(familyQuery.data?.items ?? []).map((f) => (
                <option key={f._id} value={f._id}>{f.name} ({f.relationship})</option>
              ))}
            </select>
          </label>
        )}

        <div className="grid min-w-0 gap-x-5 gap-y-5 sm:grid-cols-2">
          <label className="block min-w-0 space-y-1.5 text-xs text-zinc-400">
            <span>Patient name</span>
            <input required type="text" autoComplete="name" placeholder="Enter patient name" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </label>
          <label className="block min-w-0 space-y-1.5 text-xs text-zinc-400">
            <span>Contact phone (optional)</span>
            <input type="tel" autoComplete="tel" placeholder="Enter contact phone" value={patientPhone} onChange={(e) => setPatientPhone(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </label>
          <div className="min-w-0 space-y-1.5 text-xs text-zinc-400">
            <label htmlFor="scheduled-pickup-address" className="block">Pickup address</label>
            <input
              id="scheduled-pickup-address"
              name="pickupAddress"
              required
              type="text"
              autoComplete="street-address"
              aria-describedby="scheduled-pickup-location-status"
              placeholder="Enter pickup address"
              value={pickupAddress}
              onChange={(event) => {
                pickupLookupIdRef.current += 1;
                setIsResolvingPickup(false);
                setPickupAddress(event.target.value);
                setPickupCoordinates(null);
                setPickupLocationError(null);
              }}
              className="input-dark h-11 w-full px-3 text-sm"
            />
            <button
              type="button"
              onClick={() => void locatePickupAddress()}
              disabled={!pickupAddress.trim() || isResolvingPickup}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-xs font-semibold text-teal-300 transition hover:text-teal-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {isResolvingPickup ? 'Locating…' : 'Find address on map'}
            </button>
          </div>
          <div className="min-w-0 space-y-1.5 text-xs text-zinc-400">
            <label htmlFor="scheduled-destination-hospital" className="block">Destination hospital</label>
            <div
              className="relative"
              onBlur={(event) => {
                if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
                  setIsHospitalSearchOpen(false);
                }
              }}
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden="true" />
              <input
                id="scheduled-destination-hospital"
                name="destinationHospitalId"
                type="search"
                required
                value={hospitalSearch}
                autoComplete="off"
                onChange={(e) => {
                  setHospitalSearch(e.target.value);
                  setDestinationHospitalId('');
                  setIsHospitalSearchOpen(true);
                }}
                onFocus={() => setIsHospitalSearchOpen(true)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setIsHospitalSearchOpen(false);
                }}
                disabled={hospitals.isLoading || hospitals.isError || availableHospitals.length === 0}
                placeholder="Search hospitals by name"
                aria-label="Search hospitals by name"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={isHospitalSearchOpen}
                aria-controls="scheduled-transport-hospital-options"
                className="input-dark h-11 w-full pl-10 pr-3 text-sm"
              />
              {isHospitalSearchOpen && !hospitals.isLoading && !hospitals.isError && availableHospitals.length > 0 && (
                <div
                  id="scheduled-transport-hospital-options"
                  role="listbox"
                  aria-label="Available hospitals"
                  className="absolute inset-x-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-white/10 bg-zinc-950 p-1.5 shadow-2xl"
                >
                  {filteredHospitals.length > 0 ? filteredHospitals.map((hospital) => (
                    <button
                      key={hospital.id}
                      type="button"
                      role="option"
                      aria-selected={destinationHospitalId === hospital.id}
                      onClick={() => {
                        setDestinationHospitalId(hospital.id);
                        setHospitalSearch(hospital.name);
                        setIsHospitalSearchOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-zinc-200 transition hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    >
                      <span className="min-w-0 truncate">{hospital.name}</span>
                      {destinationHospitalId === hospital.id && <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />}
                    </button>
                  )) : (
                    <p className="px-3 py-2.5 text-sm text-zinc-400">No hospitals match that name.</p>
                  )}
                </div>
              )}
            </div>
          </div>
          <label className="block min-w-0 space-y-1.5 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5 text-zinc-300">
              <CalendarClock className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              Pickup date and time
            </span>
            <input
              required
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="input-dark h-11 w-full px-3 text-sm [color-scheme:dark]"
            />
          </label>
          <label className="block min-w-0 space-y-1.5 text-xs text-zinc-400">
            <span>Transport type</span>
            <select value={ambulanceType} onChange={(e) => setAmbulanceType(e.target.value as 'BLS' | 'ALS' | 'WHEELCHAIR_VAN')} className="input-dark h-11 w-full px-3 text-sm">
              <option value="BLS">Basic Life Support (BLS)</option>
              <option value="ALS">Advanced Life Support (ALS)</option>
              <option value="WHEELCHAIR_VAN">Wheelchair Accessible Van</option>
            </select>
          </label>
        </div>
        <section aria-labelledby="scheduled-transport-map-title" className="space-y-2">
          <h3 id="scheduled-transport-map-title" className="text-sm font-semibold text-zinc-100">
            Pickup and destination map
          </h3>
          <div className="h-[320px] min-h-[300px] overflow-hidden rounded-xl border border-white/10 bg-zinc-950">
            <MapView
              center={mapCenter}
              zoom={pickupCoordinates || hospitalCoordinates ? 13 : 11}
              markers={mapMarkers}
              onMapClick={(coordinates) => void selectPickupOnMap(coordinates)}
              autoFitBounds={Boolean(pickupCoordinates && hospitalCoordinates)}
              interactive
              className="h-full w-full"
            />
          </div>
          <p id="scheduled-pickup-location-status" aria-live="polite" className="min-h-5 text-xs text-rose-300">
            {pickupLocationError ?? (isResolvingPickup ? 'Updating pickup location…' : '')}
          </p>
        </section>
        {hospitals.isError && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            <span>Available hospitals could not be loaded.</span>
            <button type="button" onClick={() => void hospitals.refetch()} className="font-semibold underline underline-offset-2">
              Retry
            </button>
          </div>
        )}
        {!hospitals.isLoading && !hospitals.isError && availableHospitals.length === 0 && (
          <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            No available hospitals were found nearby.
          </p>
        )}
        {createMutation.isError && (
          <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            We could not book this transport. Check the details and try again.
          </p>
        )}
        <label className="block space-y-1.5 text-xs text-zinc-400">
          <input aria-label="Accessibility or equipment requirements (optional)" type="text" placeholder="Accessibility or equipment requirements" value={accessibilityNeeds} onChange={(e) => setAccessibilityNeeds(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
        </label>

        <button type="submit" disabled={createMutation.isPending || isResolvingPickup || !selectedHospital} className="h-11 w-full rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-64">
          {createMutation.isPending ? 'Booking…' : 'Confirm Scheduled Booking'}
        </button>
      </form>

      <div className="space-y-3">
        {(transports.data?.items ?? []).map((t, idx) => (
          <div key={String(t._id ?? idx)} className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-white">{String(t.patientName)} • {String(t.ambulanceType)}</p>
              <p className="text-xs text-zinc-400">
                {String(t.pickupAddress)} → {String(t.destinationAddress)}
              </p>
              <p className="text-xs font-mono text-zinc-500 mt-0.5">
                {t.scheduledFor ? new Date(String(t.scheduledFor)).toLocaleString() : ''} • {String(t.status)}
              </p>
            </div>
            {t.status !== 'CANCELLED' && t.status !== 'COMPLETED' && (
              <button
                type="button"
                onClick={() => cancelMutation.mutate(String(t._id))}
                className="px-3 py-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-300 inline-flex items-center gap-1"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
