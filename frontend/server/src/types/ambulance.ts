export const AMBULANCE_STATUSES = [
  'AVAILABLE',
  'OFFER_PENDING',
  'ASSIGNED',
  'BUSY',
  'ON_BREAK',
  'REFUELING',
  'CLEANING',
  'RESTOCKING',
  'MAINTENANCE',
  'OFFLINE',
  'UNAVAILABLE',
] as const;
export type AmbulanceStatus = (typeof AMBULANCE_STATUSES)[number];
export const DRIVER_AVAILABILITY_STATUSES = [
  'ONLINE',
  'OFFLINE',
  'BUSY',
  'OFFER_PENDING',
  'ASSIGNED',
  'ON_BREAK',
  'UNAVAILABLE',
] as const;
export type DriverAvailabilityStatus = (typeof DRIVER_AVAILABILITY_STATUSES)[number];
export const TRIP_STATUSES = [
  'DISPATCH_OFFERED',
  'ASSIGNED',
  'ACCEPTED',
  'TO_PICKUP',
  'AT_PICKUP',
  'PICKUP_VERIFICATION',
  'PATIENT_ONBOARD',
  'TO_HOSPITAL',
  'AT_HOSPITAL',
  'HANDOVER_PENDING',
  'HANDOVER_CONFIRMED',
  'COMPLETED',
  'OFFER_EXPIRED',
  'OFFER_REJECTED',
  'PATIENT_NOT_FOUND',
  'TRANSPORT_REFUSED',
  'AMBULANCE_BREAKDOWN',
  'HOSPITAL_DIVERSION',
  'BACKUP_REQUIRED',
  'CANCELLED',
  'REASSIGNED',
] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];
export interface Pagination { page:number; limit:number; total:number; totalPages:number; }
export interface ProviderProfile { id:string; name:string; registrationNumber:string; email:string; phone:string; address?:string; city?:string; state?:string; country?:string; latitude?:number; longitude?:number; serviceType:string; verificationStatus:string; accountStatus:string; createdAt:Date; updatedAt:Date; }
export interface AmbulanceView { id:string; registrationNumber:string; vehicleNumber:string; providerId:string; ambulanceType:string; capabilities:string[]; currentStatus:AmbulanceStatus; currentLatitude?:number; currentLongitude?:number; serviceArea?:string; verificationStatus:string; accountStatus:string; assignedDriver?:{id:string; fullName:string; phone:string; availabilityStatus:DriverAvailabilityStatus} | null; updatedAt:Date; }
export interface DriverView { id:string; fullName:string; email:string; phone:string; licenseNumber:string; licenseVerificationStatus:string; address?:string; city?:string; state?:string; country?:string; registeredLatitude?:number; registeredLongitude?:number; providerId:string; assignedAmbulanceId?:string; availabilityStatus:DriverAvailabilityStatus; isOnDuty?:boolean; accountStatus:string; }
export interface RequestView { id:string; requestCode:string; hospitalId:string; hospitalName?:string; hospitalLatitude?:number; hospitalLongitude?:number; situationType:string; reportedAt:Date; location?:string; latitude?:number; longitude?:number; status:string; isForSomeoneElse?:boolean; ambulanceId?:string; providerId?:string; driverId?:string; etaMinutes?:number; patientName?:string; patientPhone?:string; patientAge?:number; severity?:string; }
export interface TripView { id:string; emergencyRequestId:string; providerId:string; ambulanceId:string; driverId?:string; destinationHospitalId:string; status:TripStatus; pickupOtpVerified?:boolean; pickupOverrideReason?:string; acceptedAt?:Date; arrivedAtPickupAt?:Date; patientPickedUpAt?:Date; arrivedAtHospitalAt?:Date; completedAt?:Date; createdAt:Date; updatedAt:Date; }
