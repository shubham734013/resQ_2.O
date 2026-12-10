import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield, User, Calendar, ArrowRight, Activity, MapPin } from 'lucide-react';
import { Button } from '../components/common/Button';
import { MapView } from '../components/map/MapView';
import { useCancelEmergency, useUpdateUserProfile, useUserEmergencies, useUserProfile } from '../hooks/useUser';
import { emergencyCancellationErrorMessage } from '../services/emergencyApi';
import { mapsApi } from '../services/mapsApi';
import { ROUTES } from '../routes/routePaths';
import type { UserProfile } from '../services/userApi';
import type { MapMarker } from '../types/route';

const initialForm = (p: UserProfile) => ({
  name: p.name,
  phone: p.phone ?? '',
  address: p.address ?? '',
  city: p.city ?? '',
  state: p.state ?? '',
  country: p.country ?? '',
  latitude: p.latitude?.toString() ?? '',
  longitude: p.longitude?.toString() ?? '',
});

const ProfileForm = ({ profile, update }: { profile: UserProfile; update: ReturnType<typeof useUpdateUserProfile> }) => {
  const [form, setForm] = useState(() => initialForm(profile));
  const locationLookupIdRef = useRef(0);
  const latitudeInputRef = useRef<HTMLInputElement>(null);
  const longitudeInputRef = useRef<HTMLInputElement>(null);
  const [isResolvingLocation, setIsResolvingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const set = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const latitude = Number(form.latitude);
  const longitude = Number(form.longitude);
  const hasCoordinateInput = form.latitude.trim() !== '' || form.longitude.trim() !== '';
  const coordinates =
    form.latitude.trim() !== '' &&
    form.longitude.trim() !== '' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
      ? { latitude, longitude }
      : null;
  const hasInvalidCoordinatePair = hasCoordinateInput && !coordinates;
  const mapMarkers: MapMarker[] = coordinates
    ? [{
        id: 'profile-location',
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        title: 'Saved profile location',
        type: 'USER',
      }]
    : [];

  const searchProfileAddress = async () => {
    const address = form.address.trim();
    if (!address) return;
    const lookupId = ++locationLookupIdRef.current;
    setIsResolvingLocation(true);
    setLocationError(null);
    try {
      const place = await mapsApi.geocode(address);
      if (lookupId !== locationLookupIdRef.current) return;
      set('address', place.formattedAddress);
      set('latitude', String(place.latitude));
      set('longitude', String(place.longitude));
    } catch (error) {
      if (lookupId === locationLookupIdRef.current) {
        setLocationError(error instanceof Error ? error.message : 'We could not find that address.');
      }
    } finally {
      if (lookupId === locationLookupIdRef.current) setIsResolvingLocation(false);
    }
  };

  const selectProfileLocation = async (location: { latitude: number; longitude: number }) => {
    const lookupId = ++locationLookupIdRef.current;
    setIsResolvingLocation(true);
    setLocationError(null);
    set('address', '');
    set('latitude', String(location.latitude));
    set('longitude', String(location.longitude));
    try {
      const place = await mapsApi.reverseGeocode(location.latitude, location.longitude);
      if (lookupId === locationLookupIdRef.current) set('address', place.formattedAddress);
    } catch (error) {
      if (lookupId === locationLookupIdRef.current) {
        setLocationError(error instanceof Error ? error.message : 'We could not find an address for this map pin.');
      }
    } finally {
      if (lookupId === locationLookupIdRef.current) setIsResolvingLocation(false);
    }
  };

  const resolveCoordinateAddress = async () => {
    if (!coordinates) return;
    const lookupId = ++locationLookupIdRef.current;
    setIsResolvingLocation(true);
    setLocationError(null);
    set('address', '');
    try {
      const place = await mapsApi.reverseGeocode(coordinates.latitude, coordinates.longitude);
      if (lookupId === locationLookupIdRef.current) set('address', place.formattedAddress);
    } catch (error) {
      if (lookupId === locationLookupIdRef.current) {
        setLocationError(error instanceof Error ? error.message : 'We could not find an address for these coordinates.');
      }
    } finally {
      if (lookupId === locationLookupIdRef.current) setIsResolvingLocation(false);
    }
  };

  const handleAddressChange = (value: string) => {
    locationLookupIdRef.current += 1;
    setIsResolvingLocation(false);
    setLocationError(null);
    set('address', value);
    set('latitude', '');
    set('longitude', '');
  };

  const handleCoordinateChange = (field: 'latitude' | 'longitude', value: string) => {
    locationLookupIdRef.current += 1;
    setIsResolvingLocation(false);
    setLocationError(null);
    set('address', '');
    set(field, value);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasInvalidCoordinatePair) {
      setLocationError('Enter a valid latitude and longitude, or search for an address on the map.');
      const latitudeIsInvalid =
        form.latitude.trim() === '' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90;
      (latitudeIsInvalid ? latitudeInputRef : longitudeInputRef).current?.focus();
      return;
    }
    const payload: Parameters<typeof update.mutate>[0] = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      country: form.country.trim(),
      latitude: coordinates?.latitude ?? null,
      longitude: coordinates?.longitude ?? null,
    };
    update.mutate(payload);
  };

  return (
    <form onSubmit={submit} className="surface-float rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex items-center gap-3.5 pb-4 border-b border-white/10">
        <div className="w-12 h-12 rounded-2xl bg-teal-500/10 border border-teal-500/20 text-teal-300 flex items-center justify-center font-bold text-lg">
          {profile.name.charAt(0).toUpperCase()}
        </div>
        <div>
          <h2 className="font-bold text-zinc-100 text-base">{profile.name}</h2>
          <p className="text-xs text-zinc-400">{profile.email}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {(['name', 'phone', 'city', 'state', 'country'] as const).map((field) => (
          <label key={field} className="text-xs font-semibold text-zinc-300 capitalize block space-y-1">
            <span>{field}</span>
            <input
              name={field}
              value={form[field]}
              onChange={(e) => set(field, e.target.value)}
              type="text"
              autoComplete={
                field === 'name' ? 'name'
                  : field === 'phone' ? 'tel'
                    : field === 'city' ? 'address-level2'
                      : field === 'state' ? 'address-level1'
                        : 'country-name'
              }
              className="h-10 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs text-zinc-100 outline-none transition-all placeholder:text-zinc-500 focus:border-teal-500/50 focus:bg-white/[0.05] focus:ring-2 focus:ring-teal-500/10 font-normal"
            />
          </label>
        ))}
        <div className="space-y-1.5 text-xs font-semibold text-zinc-300 sm:col-span-2">
          <label htmlFor="profile-address" className="block">Address</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="profile-address"
              name="address"
              value={form.address}
              onChange={(event) => handleAddressChange(event.target.value)}
              type="text"
              autoComplete="street-address"
              className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-zinc-100 outline-none transition-all placeholder:text-zinc-500 focus:border-teal-500/50 focus:bg-white/[0.05] focus:ring-2 focus:ring-teal-500/10"
            />
            <button
              type="button"
              onClick={() => void searchProfileAddress()}
              disabled={!form.address.trim() || isResolvingLocation}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-teal-500/30 bg-teal-500/10 px-4 text-xs font-semibold text-teal-200 transition hover:bg-teal-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {isResolvingLocation ? 'Locating…' : 'Find on map'}
            </button>
          </div>
        </div>
        {(['latitude', 'longitude'] as const).map((field) => (
          <label key={field} className="block space-y-1 text-xs font-semibold text-zinc-300">
            <span>{field === 'latitude' ? 'Latitude (north–south)' : 'Longitude (east–west)'}</span>
            <input
              value={form[field]}
              name={field}
              id={`profile-${field}`}
              onChange={(event) => handleCoordinateChange(field, event.target.value)}
              onBlur={() => void resolveCoordinateAddress()}
              type="number"
              autoComplete="off"
              step="any"
              min={field === 'latitude' ? -90 : -180}
              max={field === 'latitude' ? 90 : 180}
              inputMode="decimal"
              ref={field === 'latitude' ? latitudeInputRef : longitudeInputRef}
              aria-describedby="profile-location-status"
              aria-invalid={Boolean(locationError) && hasInvalidCoordinatePair}
              className="h-10 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs text-zinc-100 outline-none transition-all placeholder:text-zinc-500 focus:border-teal-500/50 focus:bg-white/[0.05] focus:ring-2 focus:ring-teal-500/10 font-normal"
            />
          </label>
        ))}
      </div>

      <section aria-labelledby="profile-map-title" className="space-y-2">
        <div>
          <h3 id="profile-map-title" className="text-sm font-semibold text-zinc-100">Saved location</h3>
        </div>
        <div className="h-[320px] min-h-[300px] overflow-hidden rounded-xl border border-white/10 bg-zinc-950">
          <MapView
            center={coordinates ?? undefined}
            markers={mapMarkers}
            onMapClick={(location) => void selectProfileLocation(location)}
            interactive
            className="h-full w-full"
          />
        </div>
        <p id="profile-location-status" aria-live="polite" className="min-h-5 text-xs text-rose-300">
          {locationError ?? (isResolvingLocation ? 'Updating saved location…' : '')}
        </p>
      </section>

      {update.isError && (
        <div role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300 font-medium">
          We could not save your profile. Try again.
        </div>
      )}
      {update.isSuccess && (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-300 font-medium">
          Profile saved.
        </div>
      )}

      <div className="pt-2">
        <Button type="submit" variant="primary" disabled={update.isPending || isResolvingLocation} className="font-bold shadow-xs">
          {update.isPending ? 'Saving changes…' : 'Save Profile Changes'}
        </Button>
      </div>
    </form>
  );
};

export const ProfilePage = () => {
  const navigate = useNavigate();
  const q = useUserProfile();
  const emergencies = useUserEmergencies({ page: 1, limit: 10 });
  const cancelEmergency = useCancelEmergency();
  const update = useUpdateUserProfile();

  if (q.isLoading) {
    return (
      <div className="flex-1 max-w-3xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-4">
        <div className="h-6 w-32 bg-white/[0.06] rounded animate-pulse" />
        <div className="h-64 bg-white/[0.03] rounded-2xl border border-white/10 animate-pulse" />
      </div>
    );
  }

  if (q.isError) {
    return (
      <div className="flex-1 max-w-3xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <div className="p-5 rounded-2xl border border-rose-500/20 bg-rose-500/10 text-xs text-rose-300 space-y-2">
          <p className="font-semibold">We could not load your profile.</p>
          <Button size="sm" variant="secondary" onClick={() => void q.refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const profile = q.data;
  if (!profile) {
    return (
      <div className="flex-1 max-w-3xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <div className="p-5 rounded-2xl border border-white/10 bg-white/[0.03] text-xs text-zinc-300">
          Profile is unavailable.
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 max-w-3xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Header */}
      <header className="space-y-1.5 pb-2 border-b border-white/10">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-300 text-[11px] font-semibold">
          <User className="w-3.5 h-3.5 text-teal-400" />
          <span>Your account</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
          User Profile & Emergency History
        </h1>
      </header>

      {/* Profile Form */}
      <ProfileForm profile={profile} update={update} />

      {/* Hospital Care Requests & Appointments Navigation Card */}
      <section className="surface-float rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-zinc-100 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-indigo-400" />
              <span>Hospital requests and visits</span>
            </h2>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate('/appointments')}
            icon={<ArrowRight className="w-3.5 h-3.5" />}
            iconPosition="right"
            className="shrink-0 font-semibold"
          >
            Open Appointments
          </Button>
        </div>
      </section>

      {/* Emergency History */}
      <section className="surface-float rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="text-sm font-bold text-zinc-100 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-rose-400" />
              <span>Past emergency requests</span>
            </h2>
          </div>
        </div>

        {cancelEmergency.isError && (
          <div role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">
            {emergencyCancellationErrorMessage(cancelEmergency.error)}
          </div>
        )}

        {emergencies.isLoading ? (
          <div className="p-6 text-center text-xs text-zinc-400">Loading past emergency requests…</div>
        ) : emergencies.isError ? (
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-center justify-between">
            <span>We could not load past requests.</span>
            <Button size="sm" variant="secondary" onClick={() => void emergencies.refetch()}>Try again</Button>
          </div>
        ) : !emergencies.data?.items.length ? (
          <div className="p-6 text-center text-xs text-zinc-400">You have no past emergency requests.</div>
        ) : (
          <div className="space-y-2.5">
            {emergencies.data.items.map((item) => {
              const isActive = ['RECEIVED', 'REVIEWING', 'PREPARING', 'AMBULANCE_COORDINATION'].includes(item.status);
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-xl border border-white/10 p-3.5 transition-colors hover:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between"
                >
                  <Link
                    to={ROUTES.USER.TRACKING(item.id)}
                    aria-label={`View full details for request ${item.requestCode}`}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-100">{item.requestCode}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isActive
                              ? 'bg-amber-500/10 text-amber-300 border border-amber-500/20 animate-pulse'
                              : item.status === 'RESOLVED'
                                ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                                : 'bg-white/[0.05] text-zinc-300 border border-white/10'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="break-words text-xs text-zinc-400">
                        {item.situationType} &bull; {new Date(item.reportedAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-xs font-semibold text-rose-300">
                      View details
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>

                  {isActive && item.canCancel && (
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={cancelEmergency.isPending}
                        onClick={() => {
                          if (window.confirm('Cancel this open emergency request?')) {
                            cancelEmergency.mutate(item.id);
                          }
                        }}
                        className="text-rose-300 hover:bg-rose-500/10"
                        style={{ color: '#fda4af' }}
                      >
                        Cancel SOS
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Medical Notice */}
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs text-zinc-300 shadow-lg flex items-start gap-2.5">
        <Shield className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Important:</strong> ResQ helps people reach health care. It cannot tell what is wrong or replace emergency services. Call 112 in an emergency.
        </p>
      </section>
    </div>
  );
};
