import { z } from 'zod';
import { MEDICAL_DOC_CATEGORIES } from '../models/MedicalDocument.js';
import { SUPPORT_TICKET_CATEGORIES } from '../models/SupportTicket.js';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');

export const createTrackingShareSchema = z.object({
  recipientLabel: z.string().trim().max(80).optional(),
  expiresInMinutes: z.coerce.number().int().min(5).max(1440).default(120),
}).strict();

const familyProfileBaseSchema = z.object({
  name: z.string().trim().min(2).max(120),
  relationship: z.string().trim().min(2).max(60),
  age: z.number().int().min(0).max(120).optional(),
  dateOfBirth: z.string().trim().max(20).optional(),
  bloodGroup: z.string().trim().max(10).optional(),
  allergies: z.array(z.string().trim().max(80)).max(30).default([]),
  medicalConditions: z.array(z.string().trim().max(120)).max(30).default([]),
  currentMedications: z.array(z.string().trim().max(120)).max(30).default([]),
  accessibilityNeeds: z.string().trim().max(300).optional(),
  preferredHospitalId: objectId.optional(),
  emergencyContactPhone: z.string().trim().max(30).optional(),
  consentToShareInEmergency: z.boolean().default(false),
  guardianConsentConfirmed: z.boolean().optional(),
}).strict();

const hasRequiredGuardianConsent = (data: {
  age?: number;
  consentToShareInEmergency?: boolean;
  guardianConsentConfirmed?: boolean;
}) => !(typeof data.age === 'number' && data.age < 18 && data.consentToShareInEmergency && !data.guardianConsentConfirmed);

const guardianConsentIssue = {
  message: 'Verifiable parental/guardian consent confirmation is required for minors under 18.',
  path: ['guardianConsentConfirmed'],
};

export const familyProfileSchema = familyProfileBaseSchema.refine(hasRequiredGuardianConsent, guardianConsentIssue);
export const familyProfileUpdateSchema = familyProfileBaseSchema
  .partial()
  .refine(hasRequiredGuardianConsent, guardianConsentIssue);

export const emergencyContactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(5).max(30),
  email: z.string().trim().email().max(160).optional(),
  relationship: z.string().trim().min(2).max(60),
  isPrimary: z.boolean().default(false),
  notifyOnSos: z.boolean().default(true),
  shareLiveTracking: z.boolean().default(true),
}).strict();

export const medicalIdSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  bloodGroup: z.string().trim().max(10).optional(),
  allergies: z.array(z.string().trim().max(80)).max(30).default([]),
  medicalConditions: z.array(z.string().trim().max(120)).max(30).default([]),
  currentMedications: z.array(z.string().trim().max(120)).max(30).default([]),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: z.string().trim().max(30).optional(),
  consentToShare: z.boolean().default(false),
}).strict();

export const scheduledTransportCreateSchema = z.object({
  familyProfileId: objectId.optional(),
  patientName: z.string().trim().min(2).max(120),
  patientPhone: z.string().trim().max(30).optional(),
  pickupAddress: z.string().trim().min(3).max(300),
  pickupLatitude: z.number().finite().min(-90).max(90).optional(),
  pickupLongitude: z.number().finite().min(-180).max(180).optional(),
  destinationHospitalId: objectId.optional(),
  destinationAddress: z.string().trim().min(3).max(300),
  scheduledFor: z.coerce.date(),
  ambulanceType: z.enum(['BLS', 'ALS', 'WHEELCHAIR_VAN']).default('BLS'),
  accessibilityNeeds: z.string().trim().max(300).optional(),
  equipmentNeeds: z.string().trim().max(300).optional(),
}).strict();

export const scheduledTransportRescheduleSchema = z.object({
  scheduledFor: z.coerce.date(),
}).strict();

export const medicalDocumentUploadSchema = z.object({
  familyProfileId: objectId.optional(),
  category: z.enum(MEDICAL_DOC_CATEGORIES).default('OTHER'),
  title: z.string().trim().min(2).max(140),
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.enum(['application/pdf', 'image/png', 'image/jpeg', 'text/plain']),
  contentBase64: z.string().min(4).max(900_000),
  consentToShareWithHospital: z.boolean().default(false),
  notes: z.string().trim().max(500).optional(),
}).strict();

export const supportTicketCreateSchema = z.object({
  category: z.enum(SUPPORT_TICKET_CATEGORIES),
  subject: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(2000),
  emergencyRequestId: objectId.optional(),
  rating: z.number().int().min(1).max(5).optional(),
}).strict();

export const userPreferencesUpdateSchema = z.object({
  language: z.enum(['en', 'hi']).optional(),
  textSize: z.enum(['normal', 'large', 'xlarge']).optional(),
  highContrast: z.boolean().optional(),
  reducedMotion: z.boolean().optional(),
  simplifiedMode: z.boolean().optional(),
  locationSharingEnabled: z.boolean().optional(),
  medicalSharingEnabled: z.boolean().optional(),
  smsAlertsEnabled: z.boolean().optional(),
  pushAlertsEnabled: z.boolean().optional(),
}).strict();
