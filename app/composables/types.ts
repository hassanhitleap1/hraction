// Response shapes of the API, used by the pages.

export interface NamedRef { id: number, code: string, nameAr: string, nameEn: string }

export interface UserSummary {
  id: number
  name: string
  photoUrl: string | null
  position: string | null
  department: NamedRef | null
  branch: NamedRef | null
}

export interface RequestItem {
  id: number
  kind: 'HOURLY_LEAVE' | 'VACATION' | 'ADVANCE'
  subtype: string | null
  status: 'PENDING_DIRECTOR' | 'PENDING_HR' | 'PENDING_CEO' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
  date: string | null
  fromTime: string | null
  toTime: string | null
  hours: number | null
  startDate: string | null
  endDate: string | null
  days: number | null
  amount: number | null
  installments: number | null
  reason: string | null
  user: UserSummary
  director: { id: number, name: string } | null
  directorDecision: string | null
  directorComment: string | null
  directorDecidedAt: string | null
  hr: { id: number, name: string } | null
  hrDecision: string | null
  hrComment: string | null
  hrDecidedAt: string | null
  ceo: { id: number, name: string } | null
  ceoDecision: string | null
  ceoComment: string | null
  ceoDecidedAt: string | null
  createdAt: string
  canDecide: boolean
  canCancel: boolean
  emailSentAt?: string[]
}

export interface DeductionItem {
  id: number
  amount: number
  month: string
  reason: string
  status: 'PENDING_HR' | 'APPLIED' | 'REJECTED'
  user: UserSummary
  createdBy: { id: number, name: string }
  reviewedBy: { id: number, name: string } | null
  reviewComment: string | null
  reviewedAt: string | null
  createdAt: string
  canReview: boolean
}

export interface EmployeeItem {
  id: number
  name: string
  phone: string
  email: string | null
  smtpHost: string | null
  smtpPort: number | null
  smtpUsername: string | null
  smtpConfigured: boolean
  smtpSecure: boolean
  position: string | null
  photoUrl: string | null
  role: 'EMPLOYEE' | 'DIRECTOR' | 'HR' | 'IT' | 'CEO'
  company: 'Action Group' | 'Mobile Seven Circle' | 'Cedar'
  departmentId: number | null
  branchId: number | null
  department: (NamedRef & { hasBranches: boolean }) | null
  branch: (NamedRef & { departmentId: number }) | null
  baseSalary: number
  nationalId: string | null
  socialSecuritySalary: number | null
  socialSecurityEmployerShare: number | null
  socialSecurityEmployeeShare: number | null
  socialSecurityContribution: number | null
  dependentCount: number
  dependentContribution: number | null
  dependentEmployeeShare: number | null
  hasContract: boolean
  contractDetails: string | null
  hireDate: string | null
  isActive: boolean
  mustChangePassword: boolean
  sickLeaveDays: number | null
  showAnnualBalance: boolean
  showDepartureBalance: boolean
  /** His own weekly days off (0 = Sunday … 6 = Saturday); null = the company setting */
  weekendDays: number[] | null
  workStartTime: string | null
  workEndTime: string | null
}

export interface LookupsResponse {
  departments: (NamedRef & { hasBranches: boolean, branches: (NamedRef & { departmentId: number })[] })[]
  roles: { code: EmployeeItem['role'], nameAr: string, nameEn: string }[]
  defaults: { sickLeaveDays: number }
}

export interface AnnouncementItem {
  id: number
  title: string
  body: string
  createdAt: string
  author: { id: number, name: string, photoUrl: string | null }
  department: { id: number, nameAr: string, nameEn: string } | null
  /** Optional PDF, opened from `url` (protected: only people who can see the announcement) */
  attachment: { name: string, url: string } | null
  /** Has the current user read it? (read = gone from the home page) */
  read: boolean
}

export interface AnnouncementsResponse {
  /** Visible announcements the current user hasn't read yet */
  unread: number
  items: AnnouncementItem[]
}

export interface EmployeeDocumentItem {
  id: number
  title: string
  /** The ملحق text */
  body: string | null
  createdAt: string
  updatedAt: string
  uploadedBy: string | null
  requiresSignature: boolean
  signedAt: string | null
  /** Only older ملحقات that were uploaded as files (protected link) */
  file: { name: string, mimeType: string, url: string } | null
}

export interface GeoPointItem { latitude: number, longitude: number }

export interface AttendanceItem {
  id: number
  date: string
  user: UserSummary | null
  checkInAt: string
  checkInLocation: string | null
  checkInPoint: GeoPointItem | null
  checkOutAt: string | null
  checkOutLocation: string | null
  checkOutPoint: GeoPointItem | null
  minutes: number | null
  breaks?: { id: number, startedAt: string, endedAt: string | null }[]
}

export interface AttendanceToday {
  date: string
  checkedIn: boolean
  onBreak: boolean
  /** Active work areas assigned to this employee. */
  areas: { name: string, latitude: number, longitude: number, radiusMeters: number }[]
  records: AttendanceItem[]
}

export interface AttendanceLocationItem {
  id: number
  name: string
  latitude: number
  longitude: number
  radiusMeters: number
  isActive: boolean
  /** Employees assigned to this area */
  userIds: number[]
}
