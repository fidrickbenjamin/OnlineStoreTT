import mongoose from 'mongoose';
const {
    Schema
  } = mongoose,
  O = Schema.Types.ObjectId;
const money = {
  type: Number,
  min: 0,
  required: true,
  validate: Number.isSafeInteger
};
const model = (name, fields, options = {}) => mongoose.model(name, new Schema(fields, {
  timestamps: true,
  ...options
}));
export const AuctionSettings = model('AuctionSettings', {
  _id: String,
  enabled: {
    type: Boolean,
    default: false
  },
  platformLiveLimit: { type: Number, default: 3, min: 1, max: 20, validate: Number.isInteger },
  openEnabled: { type: Boolean, default: false },
  practiceEnabled: { type: Boolean, default: false },
  openTerms: { type: String, default: '' },
  openTermsRevision: { type: Number, default: 0 },
  openCapCents: { ...money, default: 50000 },
  openMaxOutstanding: { type: Number, default: 3, min: 1, max: 20 },
  openDefaultThreshold: { type: Number, default: 2, min: 1, max: 10 },
  bank: {
    name: String,
    holder: String,
    number: String,
    mobile: String
  },
  terms: String,
  depositCents: {
    ...money,
    default: 500
  },
  commissionBps: {
    ...money,
    default: 1000
  },
  depositMode: {
    type: String,
    enum: ['apply', 'release'],
    default: 'apply'
  },
  methods: {
    type: [String],
    default: ['NBD', 'COD', 'EXTERNAL']
  },
  deadlineHours: {
    type: Number,
    default: 24
  },
  revision: {
    type: Number,
    default: 0
  }
});
export const AuctionWallet = model('AuctionWallet', {
  _id: {
    type: O,
    ref: 'User'
  },
  handle: String,
  handleKey: String,
  practiceAllowed: { type: Boolean, default: false },
  available: {
    ...money,
    default: 0
  },
  reserved: {
    ...money,
    default: 0
  }
});
AuctionWallet.schema.index({
  handleKey: 1
}, {
  unique: true,
  sparse: true
});
export const AuctionLedger = model('AuctionLedger', {
  user: {
    type: O,
    required: true,
    index: true
  },
  kind: String,
  availableDelta: Number,
  reservedDelta: Number,
  reference: String,
  actor: O,
  available: Number,
  reserved: Number
});
AuctionLedger.schema.index({
  user: 1,
  createdAt: -1
});
export const AuctionSeller = model('AuctionSeller', {
  user: {
    type: O,
    required: true,
    unique: true
  },
  name: String,
  description: String,
  phone: String,
  community: String,
  pickup: String,
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected', 'Suspended'],
    default: 'Pending'
  },
  commissionBps: Number,
  maxLiveAuctions: { type: Number, default: 1, min: 1, max: 10, validate: Number.isInteger },
  hostingPreference: { type: String, enum: ['approved', 'single'], default: 'approved' },
  secureAllowed: { type: Boolean, default: true },
  openAllowed: { type: Boolean, default: false },
  practiceAllowed: { type: Boolean, default: false },
  settlementFrequency: {
    type: String,
    enum: ["immediate", "fortnightly", "monthly"],
    default: "immediate"
  },
  bank: {
    type: Schema.Types.Mixed,
    select: false
  },
  note: String,
  reviewedBy: O
});
const lot = new Schema({
  name: String,
  description: String,
  image: String,
  condition: String,
  startCents: money,
  incrementCents: money,
  reserveCents: Number,
  depositCents: money,
  duration: Number,
  antiSnipe: Boolean,
  maxExtensions: Number,
  extensions: {
    type: Number,
    default: 0
  },
  state: {
    type: String,
    enum: ['Queued', 'Active', 'Paused', 'Sold', 'Unsold', 'Cancelled'],
    default: 'Queued'
  },
  currentCents: Number,
  leader: O,
  leaderHandle: String,
  endAt: Date,
  remainingMs: Number,
  finishedAt: Date,
  result: O,
  attempt: { type: Number, default: 1, min: 1 },
  rerunOf: O,
  rerunTo: O
}, {
  timestamps: false
});
export const AuctionRoom = model('AuctionRoom', {
  seller: {
    type: O,
    required: true
  },
  sellerName: String,
  category: { type: String, enum: ['secure', 'open', 'practice'], default: 'secure', immutable: true },
  title: String,
  description: String,
  videoId: String,
  scheduledAt: Date,
  plannedDurationMinutes: { type: Number, default: 60, min: 10, max: 480 },
  awaitingActivation: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ['Scheduled', 'Live', 'Ended', 'Cancelled'],
    default: 'Scheduled'
  },
  lots: [lot],
  activeLot: O,
  activeDeadline: Date,
  revision: {
    type: Number,
    default: 0
  },
  muted: [O],
  moderators: [O],
  operators: [O],
  staffHistory: [O],
  commissionBps: Number,
  depositMode: String,
  deadlineHours: Number,
  methods: [String],
  terms: String,
  pickup: String,
  community: String
});
AuctionRoom.schema.index({
  status: 1,
  activeDeadline: 1
});
AuctionRoom.schema.index({
  seller: 1,
  createdAt: -1
});
AuctionRoom.schema.index({seller: 1, status: 1, scheduledAt: 1});
AuctionRoom.schema.index({status: 1, videoId: 1});
AuctionRoom.schema.index({operators: 1, status: 1});
// A single transactional write prevents concurrent starts from exceeding either limit.
export const AuctionHostingGate = model('AuctionHostingGate', {
  _id: String,
  epoch: { type: Number, default: 0 }
});
export const AuctionBid = model('AuctionBid', {
  room: {
    type: O,
    required: true
  },
  lot: O,
  user: O,
  handle: String,
  amountCents: money,
  category: { type: String, enum: ['secure', 'open', 'practice'], default: 'secure' },
  termsAcceptedAt: Date,
  key: String
});
AuctionBid.schema.index({
  user: 1,
  key: 1
}, {
  unique: true
});
AuctionBid.schema.index({
  room: 1,
  lot: 1,
  createdAt: -1
});
export const AuctionChat = model('AuctionChat', {
  room: {
    type: O,
    index: true
  },
  user: O,
  handle: String,
  message: String,
  hidden: {
    type: Boolean,
    default: false
  }
});
AuctionChat.schema.index({
  room: 1,
  createdAt: -1
});
export const AuctionPurchase = model('AuctionPurchase', {
  room: O,
  lot: O,
  user: {
    type: O,
    index: true
  },
  seller: {
    type: O,
    index: true
  },
  sellerName: String,
  handle: String,
  item: String,
  description: String,
  image: String,
  category: { type: String, enum: ['secure', 'open', 'practice'], default: 'secure', immutable: true },
  budgetState: { type: String, enum: ['Committed', 'Spent', 'Released'], default: undefined },
  nonPayment: { type: Boolean, default: false },
  winningCents: money,
  depositCents: money,
  depositMode: String,
  depositState: {
    type: String,
    enum: ['Reserved', 'Applied', 'Released'],
    default: 'Reserved'
  },
  commissionCents: money,
  sellerDueCents: money,
  methods: [String],
  deadline: Date,
  wonAt: Date,
  readAt: Date,
  community: String,
  pickup: String,
  fulfilment: String,
  address: {
    name: String,
    phone: String,
    community: String,
    details: String
  },
  feeCents: Number,
  driverCents: Number,
  quoteNote: String,
  quoteAccepted: {
    type: Boolean,
    default: false
  },
  method: String,
  payment: {
    type: String,
    enum: ['Due', 'Review', 'Paid', 'RefundPending', 'Refunded', 'Cancelled'],
    default: 'Due'
  },
  proof: O,
  paymentReference: String,
  paidAt: Date,
  paidBy: O,
  refundedAt: Date,
  refundReference: String,
  stage: {
    type: String,
    enum: ['Won', 'Checkout', 'Ready', 'Assigned', 'PickedUp', 'Delivered', 'Cancelled'],
    default: 'Won'
  },
  driver: O,
  driverName: String,
  driverPaidAt: Date,
  driverReference: String,
  settledAt: Date,
  settlementReference: String,
  settledBy: O,
  payoutRequestedAt: Date,
  emailQueuedAt: Date,
  reminderQueuedAt: Date,
  notes: [{
    at: Date,
    by: O,
    message: String
  }],
  revision: {
    type: Number,
    default: 0
  }
});
AuctionPurchase.schema.index({
  room: 1,
  lot: 1
}, {
  unique: true
});
export const AuctionProof = model('AuctionProof', {
  user: {
    type: O,
    index: true
  },
  purpose: {
    type: String,
    enum: ['topup', 'purchase'],
    required: true
  },
  purchase: O,
  amountCents: money,
  reference: String,
  referenceKey: String,
  hash: String,
  mime: String,
  data: {
    type: Buffer,
    select: false
  },
  key: String,
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected'],
    default: 'Pending'
  },
  reviewedBy: O,
  reviewedAt: Date,
  note: String,
  bankSnapshot: {
    name: String,
    holder: String,
    number: String,
    mobile: String
  }
});
AuctionProof.schema.index({
  user: 1,
  key: 1
}, {
  unique: true
});
AuctionProof.schema.index({
  hash: 1
}, {
  unique: true
});
AuctionProof.schema.index({
  referenceKey: 1
}, {
  unique: true
});
export const AuctionAudit = model('AuctionAudit', {
  actor: O,
  action: String,
  target: String,
  detail: String
});
export const AuctionReconciliation = model("AuctionReconciliation", {
  direction: {
    type: String,
    enum: ["incoming", "outgoing"]
  },
  referenceKey: String,
  reference: String,
  target: String,
  actor: O,
  amountCents: money
});
AuctionReconciliation.schema.index({
  direction: 1,
  referenceKey: 1
}, {
  unique: true
});
export const AuctionRefund = model("AuctionRefund", {
  user: {
    type: O,
    index: true
  },
  handle: String,
  amountCents: money,
  key: String,
  status: {
    type: String,
    enum: ["Reserved", "Completed", "Cancelled"],
    default: "Reserved"
  },
  reference: String,
  reviewedBy: O
});
AuctionRefund.schema.index({
  user: 1,
  key: 1
}, {
  unique: true
});
// Non-cash balances live in their own collection. Never use AuctionWallet or AuctionLedger for these.
export const AuctionBudget = model('AuctionBudget', {
  user: { type: O, required: true },
  category: { type: String, enum: ['open', 'practice'], required: true },
  available: { ...money, default: 0 },
  reserved: { ...money, default: 0 },
  committed: { ...money, default: 0 },
  activeCount: { ...money, default: 0 },
  spent: { ...money, default: 0 },
  paidCount: { ...money, default: 0 },
  defaults: { ...money, default: 0 },
  suspended: { type: Boolean, default: false },
  restrictionNote: String,
  acceptedAt: Date,
  termsRevision: Number,
  revision: { type: Number, default: 0 }
});
AuctionBudget.schema.index({ user: 1, category: 1 }, { unique: true });
export const AuctionBudgetLedger = model('AuctionBudgetLedger', {
  user: { type: O, required: true, index: true },
  category: { type: String, enum: ['open', 'practice'], required: true },
  kind: String, reference: String, actor: O,
  available: money, reserved: money, committed: money, spent: money,
  termsRevision: Number, termsSnapshot: String, acceptedAt: Date
});
AuctionBudgetLedger.schema.index({ user: 1, category: 1, createdAt: -1 });
AuctionPurchase.schema.index({ user: 1, category: 1, payment: 1, deadline: 1 });
export const models = [AuctionHostingGate, AuctionBudget, AuctionBudgetLedger, AuctionSettings, AuctionWallet, AuctionLedger, AuctionSeller, AuctionRoom, AuctionBid, AuctionChat, AuctionPurchase, AuctionProof, AuctionAudit, AuctionReconciliation, AuctionRefund];
