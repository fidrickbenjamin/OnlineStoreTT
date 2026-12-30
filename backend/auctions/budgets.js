import { AuctionBudget, AuctionBudgetLedger, AuctionPurchase, AuctionWallet } from './models.js';
import { fail } from '../hubs/rules.js';
import { fullAdmin } from '../hubs/permissions.js';

export const categoryOf = row => row?.category || 'secure';
export const categoryEnabled = (c, category) => category === 'secure' ? c.enabled === true : category === 'open' ? c.openEnabled === true : category === 'practice' && c.practiceEnabled === true;
export const categoryFilter = category => category === 'secure' ? { $or: [{ category: 'secure' }, { category: { $exists: false } }] } : { category };
export const categoryInput = value => {
  if (!['secure', 'open', 'practice'].includes(value)) fail('Choose a valid auction category.');
  return value;
};
export const sellerAllowed = (seller, category) => category === 'secure' ? seller.secureAllowed !== false : category === 'open' ? seller.openAllowed === true : seller.practiceAllowed === true;
export const PRACTICE_TERMS = 'Private practice auction. All bid credits and payments are simulated. No real purchase, payment, delivery or payout is required or permitted.';
export const practiceAllowed = async (user, session) => fullAdmin(user) || !!(await AuctionWallet.findById(user._id).session(session || null))?.practiceAllowed;
export async function requirePractice(user, session) {
  if (!user || !(await practiceAllowed(user, session))) fail('This practice auction is available to approved test accounts only.', 403);
}
export const budgetView = b => ({
  available: b?.available || 0, reserved: b?.reserved || 0, committed: b?.committed || 0, spent: b?.spent || 0,
  activeCount: b?.activeCount || 0, paidCount: b?.paidCount || 0, defaults: b?.defaults || 0, suspended: !!b?.suspended,
  restrictionNote: b?.restrictionNote || '', acceptedAt: b?.acceptedAt, termsRevision: b?.termsRevision,
  revision: b?.revision || 0
});
export const budgetTotal = b => (b?.available || 0) + (b?.reserved || 0) + (b?.committed || 0) + (b?.spent || 0);
export function setBudgetValues(b, total) {
  // A new budget can start after all previous bids and obligations resolve.
  // Otherwise it changes the absolute cap, never grants additive credits.
  const held = (b.reserved || 0) + (b.committed || 0);
  const spent = held ? b.spent || 0 : 0;
  if (total < held + spent) fail('Budget cannot be lower than existing bids, commitments and spent credits.', 409);
  return { available: total - held - spent, spent };
}
export async function budgetRecord(s, b, kind, reference, actor, termsSnapshot) {
  await AuctionBudgetLedger.create([{ user: b.user, category: b.category, kind, reference: String(reference), actor,
    available: b.available, reserved: b.reserved, committed: b.committed, spent: b.spent, termsRevision: b.termsRevision, acceptedAt: b.acceptedAt, termsSnapshot }], {session:s});
}
export async function loadBudget(s, user, category, total, c, revision) {
  const b = await AuctionBudget.findOne({user, category}).session(s);
  if ((b?.revision || 0) !== revision) fail('Bidding budget changed. Refresh and try again.',409);
  if (b?.suspended) fail('Open bidding privileges are suspended. Contact support.',403);
  const fields = setBudgetValues(b || {}, total);
  const row = b || new AuctionBudget({user,category});
  Object.assign(row, fields, {acceptedAt:new Date(), termsRevision:c.openTermsRevision||0, revision:row.revision+1});
  await row.save({session:s});
  await budgetRecord(s,row,'budget-set',row._id,user,category==='practice'?PRACTICE_TERMS:c.openTerms);
  return row;
}
export async function adjustBudget(s, user, category, deltas, kind, reference, actor) {
  const filter = {user, category}, inc = {revision:1};
  for (const [k,v] of Object.entries(deltas)) {
    if (!['available','reserved','committed','spent','paidCount','defaults','activeCount'].includes(k) || !Number.isSafeInteger(v)) fail('Invalid non-cash movement.',500);
    if (v<0) filter[k] = {$gte:-v};
    inc[k] = v;
  }
  const b = await AuctionBudget.findOneAndUpdate(filter,{$inc:inc},{new:true,session:s});
  if (!b) fail('Insufficient bidding budget or inconsistent reservation.',409);
  await budgetRecord(s,b,kind,reference,actor);
  return b;
}
export async function checkBudget(s,user,category,c,delta,ownLead=false) {
  const b=await AuctionBudget.findOne({user,category}).session(s);
  if (!b?.acceptedAt || (category==='open' && b.termsRevision!==(c.openTermsRevision||0))) fail('Set your bidding budget and accept the current responsible bidding terms.',409);
  if (b.suspended) fail('Your bidding privileges are suspended.',403);
  if (b.available<delta) fail('Your declared bidding budget is too low for this bid.',409);
  if (category==='open') {
    if (budgetTotal(b)>c.openCapCents) fail('Your budget exceeds the current limit. Update it before bidding.',409);
    const unpaid={user,category:'open',payment:{$in:['Due','Review']}};
    if (await AuctionPurchase.exists({...unpaid,deadline:{$lt:new Date()}}).session(s)) fail('Resolve your overdue winning purchase before placing another open bid.',409);
    if (!ownLead && (await AuctionPurchase.countDocuments(unpaid).session(s))+(b.activeCount||0)>=c.openMaxOutstanding) fail('You have reached the outstanding purchase limit.',409);
  }
  return b;
}
export async function releaseLeader(s,r,l,kind,actor) {
  const category=categoryOf(r);
  if(category==='secure') return null; // secure wallet is handled by the existing engine.
  return adjustBudget(s,l.leader,category,{available:l.currentCents,reserved:-l.currentCents,activeCount:-1},kind,l._id,actor);
}
export async function finishBudgetPurchase(s,p,actor,action,nonPayment=false,threshold=2) {
  const category=categoryOf(p);
  if(category==='secure'||p.budgetState!=='Committed') fail('Invalid bidding commitment state.',409);
  const paid=action==='paid';
  const b=await adjustBudget(s,p.user,category,{committed:-p.winningCents, [paid?'spent':'available']:p.winningCents,...(paid?{paidCount:1}:nonPayment&&category==='open'?{defaults:1}:{})},paid?'purchase-paid':'purchase-cancelled',p._id,actor);
  if(nonPayment&&category==='open'&&b.defaults>=threshold){b.suspended=true;b.restrictionNote='Repeated non-payment';await b.save({session:s});}
  p.budgetState=paid?'Spent':'Released';
  p.nonPayment=!!(nonPayment&&category==='open');
}
