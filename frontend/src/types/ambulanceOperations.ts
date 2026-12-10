export type AmbulanceStatus='AVAILABLE'|'BUSY'|'OFFLINE'|'MAINTENANCE';
export type DriverAvailabilityStatus='ONLINE'|'OFFLINE'|'BUSY';
export type TripStatus='ASSIGNED'|'ACCEPTED'|'TO_PICKUP'|'AT_PICKUP'|'PATIENT_ONBOARD'|'TO_HOSPITAL'|'AT_HOSPITAL'|'COMPLETED'|'CANCELLED';
export interface Pagination{page:number;limit:number;total:number;totalPages:number}
export interface ProviderProfile{id:string;name:string;registrationNumber:string;email:string;phone:string;address?:string;city?:string;state?:string;country?:string;latitude?:number;longitude?:number;serviceType:string;verificationStatus:string;accountStatus:string;createdAt:string;updatedAt:string}
export interface Ambulance{id:string;registrationNumber:string;vehicleNumber:string;providerId:string;ambulanceType:string;capabilities:string[];currentStatus:AmbulanceStatus;currentLatitude?:number;currentLongitude?:number;serviceArea?:string;verificationStatus:string;accountStatus:string;assignedDriver?:{id:string;fullName:string;phone:string;availabilityStatus:DriverAvailabilityStatus}|null;updatedAt:string}
export interface Driver{id:string;fullName:string;email:string;phone:string;licenseNumber:string;licenseVerificationStatus:string;address?:string;city?:string;state?:string;country?:string;registeredLatitude?:number;registeredLongitude?:number;providerId:string;assignedAmbulanceId?:string;availabilityStatus:DriverAvailabilityStatus;accountStatus:string}
export interface AmbulanceRequest{id:string;requestCode:string;hospitalId:string;hospitalName?:string;hospitalLatitude?:number;hospitalLongitude?:number;situationType:string;reportedAt:string;location?:string;latitude?:number;longitude?:number;status:string;isForSomeoneElse?:boolean;ambulanceId?:string;providerId?:string;driverId?:string;etaMinutes?:number;patientName?:string;patientPhone?:string;patientAge?:number;severity?:string}
export interface Trip{id:string;emergencyRequestId:string;providerId:string;ambulanceId:string;driverId?:string;destinationHospitalId:string;status:TripStatus;pickupOtpVerified?:boolean;pickupOverrideReason?:string;acceptedAt?:string;arrivedAtPickupAt?:string;patientPickedUpAt?:string;arrivedAtHospitalAt?:string;completedAt?:string;createdAt:string;updatedAt:string}
export interface DriverTripDetails extends Trip{
  request:AmbulanceRequest;
  ambulance:null|{id:string;vehicleNumber:string;registrationNumber:string;ambulanceType:string};
}
