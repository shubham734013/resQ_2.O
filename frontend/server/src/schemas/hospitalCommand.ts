import { z } from 'zod';
import { BED_STATUSES, BED_TYPES } from '../models/HospitalBed.js';
import { RESOURCE_STATUSES, RESOURCE_TYPES } from '../models/HospitalResourceItem.js';
import { CLINICAL_URGENCY_LEVELS, TRIAGE_PROTOCOLS } from '../models/HospitalTriageRecord.js';
import { HOSPITAL_STAFF_ROLES } from '../models/HospitalStaffMember.js';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');

export const bedCreateSchema = z.object({
  bedCode: z.string().trim().min(1).max(60).optional(),
  displayName: z.string().trim().max(120).optional(),
  bedType: z.enum(BED_TYPES),
  customCategory: z.string().trim().max(80).optional(),
  departmentId: objectId.optional(),
  departmentName: z.string().trim().max(120).optional(),
  building: z.string().trim().max(80).optional(),
  floor: z.string().trim().max(40).optional(),
  ward: z.string().trim().max(80).optional(),
  roomNumber: z.string().trim().max(40).optional(),
  status: z.enum(BED_STATUSES).optional(),
  oxygenSupport: z.boolean().optional(),
  ventilatorCompatible: z.boolean().optional(),
  equipment: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  accessibilityFeatures: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  notes: z.string().trim().max(500).optional(),
}).strict();

export const bedBulkCreateSchema = z.object({
  bedType: z.enum(BED_TYPES),
  customCategory: z.string().trim().max(80).optional(),
  departmentId: objectId.optional(),
  departmentName: z.string().trim().max(120).optional(),
  building: z.string().trim().max(80).optional(),
  floor: z.string().trim().max(40).optional(),
  ward: z.string().trim().max(80).optional(),
  roomNumber: z.string().trim().max(40).optional(),
  count: z.coerce.number().int().min(1).max(100),
  prefix: z.string().trim().max(24).optional(),
  startNumber: z.coerce.number().int().min(1).max(9999).optional(),
  oxygenSupport: z.boolean().optional(),
  ventilatorCompatible: z.boolean().optional(),
  equipment: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  accessibilityFeatures: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  notes: z.string().trim().max(500).optional(),
}).strict();

export const bedUpdateSchema = z.object({
  displayName: z.string().trim().max(120).optional(),
  bedType: z.enum(BED_TYPES).optional(),
  customCategory: z.string().trim().max(80).optional(),
  departmentId: z.union([objectId, z.null()]).optional(),
  departmentName: z.string().trim().max(120).optional(),
  building: z.string().trim().max(80).optional(),
  floor: z.string().trim().max(40).optional(),
  ward: z.string().trim().max(80).optional(),
  roomNumber: z.string().trim().max(40).optional(),
  oxygenSupport: z.boolean().optional(),
  ventilatorCompatible: z.boolean().optional(),
  equipment: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  accessibilityFeatures: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  notes: z.string().trim().max(500).optional(),
  reason: z.string().trim().max(300).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field must be provided.');

export const bedReserveSchema = z.object({
  emergencyRequestId: objectId,
  expiresInMinutes: z.coerce.number().int().min(5).max(240).default(30),
  reason: z.string().trim().max(300).optional(),
}).strict();

export const bedReservationExtendSchema = z.object({
  additionalMinutes: z.coerce.number().int().min(5).max(240).default(30),
  reason: z.string().trim().max(300).optional(),
}).strict();

export const bedAllocateSchema = z.object({
  emergencyRequestId: objectId.optional(),
  patientLabel: z.string().trim().min(1).max(120),
  temporaryPatientId: z.string().trim().max(60).optional(),
  reason: z.string().trim().max(300).optional(),
}).strict();

export const bedTransferSchema = z.object({
  targetBedId: objectId,
  reason: z.string().trim().max(300).optional(),
}).strict();

export const bedReleaseSchema = z.object({
  nextStatus: z.enum(['CLEANING', 'AVAILABLE']).default('CLEANING'),
  reason: z.string().trim().max(300).optional(),
}).strict();

export const bedQrActionSchema = z.object({
  reason: z.string().trim().max(300).optional(),
}).strict();

export const bedRetireSchema = z.object({
  reason: z.string().trim().min(2).max(300),
}).strict();

export const bedStatusUpdateSchema = z.object({
  status: z.enum(BED_STATUSES),
  allocatedEmergencyId: objectId.optional(),
  allocatedPatientLabel: z.string().trim().max(120).optional(),
  allocatedTemporaryPatientId: z.string().trim().max(60).optional(),
  reason: z.string().trim().max(300).optional(),
}).strict();

export const departmentUpsertSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  operationalAvailability: z.enum(['AVAILABLE', 'LIMITED', 'UNAVAILABLE']).default('AVAILABLE'),
  receivingEmergency: z.boolean().default(true),
  staffOnDutyCount: z.number().int().min(0).default(0),
  bedCapacity: z.number().int().min(0).default(0),
  equipmentSummary: z.string().trim().max(300).optional(),
  contactPhone: z.string().trim().max(30).optional(),
  coordinatorName: z.string().trim().max(120).optional(),
  operatingHours: z.string().trim().max(100).optional(),
}).strict();

export const resourceItemUpsertSchema = z.object({
  resourceType: z.enum(RESOURCE_TYPES),
  name: z.string().trim().min(2).max(120),
  totalUnits: z.number().int().min(0),
  availableUnits: z.number().int().min(0),
  reservedUnits: z.number().int().min(0).default(0),
  inUseUnits: z.number().int().min(0).default(0),
  maintenanceUnits: z.number().int().min(0).default(0),
  minimumThreshold: z.number().int().min(0).default(1),
  status: z.enum(RESOURCE_STATUSES).default('AVAILABLE'),
}).strict();

export const clinicalTriageSchema = z.object({
  emergencyRequestId: objectId,
  clinicianAssignedUrgency: z.enum(CLINICAL_URGENCY_LEVELS),
  operationalPriority: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
  protocol: z.enum(TRIAGE_PROTOCOLS).default('STANDARD'),
  patientIdentityUnknown: z.boolean().default(false),
  temporaryIdentifier: z.string().trim().max(60).optional(),
  assessedByName: z.string().trim().min(2).max(120),
  assessedByRole: z.enum(['DOCTOR', 'TRIAGE_NURSE', 'EMERGENCY_COORDINATOR', 'HOSPITAL_ADMIN']),
  notes: z.string().trim().max(1000).optional(),
}).strict();

export const diversionRequestSchema = z.object({
  emergencyRequestId: objectId,
  reason: z.string().trim().min(3).max(500),
  unavailableDepartment: z.string().trim().max(120).optional(),
  unavailableResource: z.string().trim().max(120).optional(),
  proposedTargetHospitalId: objectId.optional(),
}).strict();

export const transferCreateSchema = z.object({
  receivingHospitalId: objectId,
  emergencyRequestId: objectId.optional(),
  patientName: z.string().trim().min(2).max(120),
  patientIdentityUnknown: z.boolean().default(false),
  reason: z.string().trim().min(3).max(500),
  requiredCapabilities: z.array(z.string().trim().max(80)).max(20).default([]),
}).strict();

export const transferRespondSchema = z.object({
  action: z.enum(['ACKNOWLEDGE', 'REJECT', 'IN_TRANSIT', 'ARRIVED', 'HANDOVER_CONFIRMED', 'CANCEL']),
  rejectionReason: z.string().trim().max(300).optional(),
}).strict();

export const staffCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160).transform((value) => value.toLowerCase()),
  staffRole: z.enum(HOSPITAL_STAFF_ROLES),
  departmentId: objectId.optional(),
  permissions: z.array(z.string().trim().max(80)).max(30).optional(),
}).strict();

export const staffUpdateSchema = z.object({
  staffRole: z.enum(HOSPITAL_STAFF_ROLES).optional(),
  departmentId: z.union([objectId, z.null()]).optional(),
  permissions: z.array(z.string().trim().max(80)).max(30).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field must be provided.');

export const staffShiftSchema = z.object({
  onDuty: z.boolean(),
}).strict();

export type StaffCreateInput = z.infer<typeof staffCreateSchema>;
export type StaffUpdateInput = z.infer<typeof staffUpdateSchema>;

export const hospitalDocumentSchema = z.object({
  documentType: z.enum(['REGISTRATION', 'CLINICAL_LICENSE', 'ACCREDITATION', 'EMERGENCY_DEPT_CERT', 'OTHER']),
  title: z.string().trim().min(2).max(140),
  documentNumber: z.string().trim().min(2).max(100),
  expiresAt: z.coerce.date().optional(),
}).strict();

export const mciCreateSchema = z.object({
  title: z.string().trim().min(3).max(160),
  mobilizedDepartments: z.array(z.string().trim().max(80)).max(20).default([]),
  notes: z.string().trim().max(1000).optional(),
  activateNow: z.boolean().default(false),
}).strict();

export const hospitalSettingsUpdateSchema = z.object({
  audioAlerts: z.boolean().optional(),
  traumaPreAlertNotification: z.boolean().optional(),
  autoAcknowledgeNotification: z.boolean().optional(),
  capacityThresholdPercent: z.number().int().min(10).max(100).optional(),
  escalationMinutes: z.number().int().min(1).max(60).optional(),
  language: z.enum(['en', 'hi']).optional(),
  highContrast: z.boolean().optional(),
  theme: z.enum(['dark', 'light']).optional(),
  emergencyEntranceLabel: z.string().trim().max(160).optional(),
}).strict();
