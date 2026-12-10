export const BED_CATEGORY_OPTIONS = [
  { value: 'EMERGENCY', label: 'Emergency' },
  { value: 'ICU', label: 'ICU' },
  { value: 'GENERAL_WARD', label: 'General Ward' },
  { value: 'PRIVATE_ROOM', label: 'Private Room' },
  { value: 'SEMI_PRIVATE_ROOM', label: 'Semi-Private Room' },
  { value: 'ISOLATION', label: 'Isolation' },
  { value: 'PEDIATRIC', label: 'Pediatric' },
  { value: 'NICU', label: 'NICU' },
  { value: 'PICU', label: 'PICU' },
  { value: 'HDU', label: 'HDU' },
  { value: 'RECOVERY', label: 'Recovery' },
  { value: 'OXYGEN_SUPPORTED', label: 'Oxygen Supported' },
  { value: 'PRIVATE', label: 'Private (Legacy)' },
  { value: 'CUSTOM', label: 'Hospital Custom Category' },
] as const;

export const BED_STATUS_OPTIONS = [
  'AVAILABLE',
  'RESERVED',
  'OCCUPIED',
  'CLEANING',
  'MAINTENANCE',
  'UNAVAILABLE',
] as const;

export type BedStatusType = (typeof BED_STATUS_OPTIONS)[number];

export const BED_STATUS_STYLES: Record<BedStatusType, { badge: string; dot: string; label: string }> = {
  AVAILABLE: {
    badge: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
    dot: 'bg-emerald-400',
    label: 'Available',
  },
  RESERVED: {
    badge: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
    dot: 'bg-amber-400',
    label: 'Reserved',
  },
  OCCUPIED: {
    badge: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
    dot: 'bg-rose-400',
    label: 'Occupied',
  },
  CLEANING: {
    badge: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
    dot: 'bg-sky-400',
    label: 'Cleaning',
  },
  MAINTENANCE: {
    badge: 'border-orange-500/35 bg-orange-500/15 text-orange-300',
    dot: 'bg-orange-400',
    label: 'Maintenance',
  },
  UNAVAILABLE: {
    badge: 'border-zinc-500/35 bg-zinc-500/15 text-zinc-300',
    dot: 'bg-zinc-400',
    label: 'Unavailable',
  },
};

export interface BedRecord {
  _id: string;
  hospitalId: string;
  bedUid?: string;
  bedCode: string;
  displayName?: string;
  bedType: string;
  customCategory?: string;
  departmentId?: string;
  departmentName?: string;
  building?: string;
  floor?: string;
  ward?: string;
  roomNumber?: string;
  status: BedStatusType;
  oxygenSupport?: boolean;
  ventilatorCompatible?: boolean;
  equipment?: string[];
  accessibilityFeatures?: string[];
  notes?: string;
  qrToken?: string;
  qrStatus?: 'ACTIVE' | 'REVOKED';
  qrVersion?: number;
  qrGeneratedAt?: string;
  qrHistory?: Array<{
    qrToken: string;
    version: number;
    action: string;
    changedAt: string;
    reason?: string;
  }>;
  reservedByEmergencyId?: string;
  reservationExpiresAt?: string;
  allocatedEmergencyId?: string;
  allocatedPatientLabel?: string;
  allocatedTemporaryPatientId?: string;
  allocatedAt?: string;
  lastCleanedAt?: string;
  lastVerifiedAt?: string;
  isRetired?: boolean;
  retiredAt?: string;
  retirementReason?: string;
  history?: Array<{
    status: string;
    previousStatus?: string;
    action?: string;
    changedAt: string;
    actorId?: string;
    reason?: string;
    patientLabel?: string;
  }>;
  createdAt?: string;
  updatedAt?: string;
}

export const buildBedQrUrl = (qrToken: string): string => {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/hospital/beds?qr=${encodeURIComponent(qrToken)}`;
  }
  return `resq://bed/${encodeURIComponent(qrToken)}`;
};

export const formatBedCategory = (bedType: string, customCategory?: string): string => {
  if (bedType === 'CUSTOM' && customCategory) return customCategory;
  return BED_CATEGORY_OPTIONS.find((o) => o.value === bedType)?.label ?? bedType.replace(/_/g, ' ');
};
