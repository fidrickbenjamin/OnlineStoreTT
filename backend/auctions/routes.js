import express from 'express';
import mongoose from 'mongoose';
import * as c from './controllers.js';
import { settleExpired } from './engine.js';
import { AuctionRoom, AuctionPurchase } from './models.js';
import { isAuthenticatedUser as auth } from '../middlewares/auth.js';
import { requireFullAdmin } from '../hubs/permissions.js';
import { limit } from '../hubs/limits.js';
import catchAsync from '../middlewares/catchAsyncErrors.js';
const router = express.Router(),
  run = name => catchAsync(c[name]);
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.param('id', (req, res, next, id) => mongoose.isValidObjectId(id) ? next() : res.status(400).json({
  message: 'Invalid auction identifier.'
}));
router.get('/config', run('publicConfig'));
router.get('/rooms', limit('auction-list', 60, 60000), run('list'));
router.get('/rooms/:id', limit('auction-room', 100, 60000), run('room'));
// One snapshot per active room per second, rather than a database query for each viewer.
const channels = new Map();
function disconnect(ch, client) {
  ch.clients.delete(client);
  if (!ch.clients.size) {
    clearInterval(ch.timer);
    channels.delete(ch.id);
  }
}
async function broadcast(ch) {
  if (ch.busy) return;
  ch.busy = true;
  try {
    const data = await c.snapshot(ch.id),
      state = JSON.stringify({
        room: data.room,
        bids: data.bids,
        chat: data.chat,
        viewers: ch.clients.size
      }),
      changed = ch.lastHash !== state;
    ch.lastHash = state;
    const payload = changed ? `data: ${JSON.stringify({
      ...data,
      viewers: ch.clients.size
    })}\n\n` : `event: clock\ndata: ${JSON.stringify({
      serverNow: data.serverNow
    })}\n\n`;
    for (const client of ch.clients) {
      if (client.writableEnded || client.destroyed || !client.write(payload)) {
        disconnect(ch, client);
        client.end();
      }
    }
  } catch {
    for (const client of ch.clients) {
      client.write('event: unavailable\ndata: {}\n\n');
      client.end();
    }
    ch.clients.clear();
    clearInterval(ch.timer);
    channels.delete(ch.id);
  } finally {
    ch.busy = false;
  }
}
router.get('/rooms/:id/events', limit('auction-stream', 30, 60000), catchAsync(async (req, res) => {
  if (!(await AuctionRoom.exists({
    _id: req.params.id, category:{$ne:'practice'}, awaitingActivation:{$ne:true}
  }))) return res.status(404).json({
    message: 'Auction not found.'
  });
  let ch = channels.get(req.params.id);
  if (!ch) {
    if (channels.size >= 30) return res.status(503).json({
      message: 'Live channel capacity reached; retry shortly.'
    });
    ch = {
      id: req.params.id,
      clients: new Set(),
      busy: false,
      timer: null
    };
    channels.set(ch.id, ch);
    ch.timer = setInterval(() => broadcast(ch), 1000);
    ch.timer.unref?.();
  }
  if (ch.clients.size >= 250) return res.status(503).json({
    message: 'Live channel full; retry shortly.'
  });
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.flushHeaders();
  res.write('retry: 2000\n\n');
  ch.clients.add(res);
  ch.lastHash = null;
  res.on('close', () => disconnect(ch, res));
  void broadcast(ch);
}));
router.use(auth);
router.get('/me', run('me'));
router.get('/wallet', run('wallet'));
router.get('/practice/rooms', run('practiceRooms'));
router.get('/practice/rooms/:id', limit('auction-practice-room',100,60000),run('practiceRoom'));
router.post('/budget', limit('auction-budget',20,60000),run('setBudget'));
router.put('/seller/hosting', limit('auction-hosting-preference',20,60000),run('saveSellerHosting'));
router.put('/seller/bank', limit('auction-seller-bank', 8, 3600000), run('saveSellerBank'));
router.get('/rooms/:id/host-view',limit('auction-host-view',100,60000),run('hostView'));
router.get('/rooms/:id/team',limit('auction-team',60,60000),run('roomTeam'));
router.get('/rooms/:id/access', run('roomAccess'));
router.post('/profile', limit('auction-handle', 12, 3600000), run('profile'));
router.post('/seller', limit('auction-seller', 10, 3600000), run('applySeller'));
router.get('/studio', run('studio'));
router.post('/photos', limit('auction-photo', 25, 3600000), run('uploadLotPhoto'));
router.post('/rooms', limit('auction-create', 10, 3600000), run('createRoom'));
router.post('/rooms/:id/control', limit('auction-control', 100, 60000), run('control'));
router.post('/rooms/:id/bid', limit('auction-bid', 90, 60000), run('placeBid'));
router.post('/rooms/:id/chat', limit('auction-chat', 25, 60000), run('chat'));
router.post('/rooms/:id/moderate', limit('auction-moderate', 60, 60000), run('moderate'));
router.post('/topups', limit('auction-topup', 12, 3600000), run('topup'));
router.get('/proofs/:id', run('proofImage'));
router.post('/purchases/:id/read', run('readPurchase'));
router.post('/purchases/:id/checkout', run('checkout'));
router.post('/purchases/:id/proof', limit('auction-proof', 12, 3600000), run('purchaseProof'));
router.get('/purchases/:id/confirmation', run('receipt'));
router.post('/purchases/:id/seller', run('sellerAction'));
router.get('/driver', run('driverPurchases'));
router.post('/driver/:id/progress', run('driverProgress'));
router.use('/admin', requireFullAdmin);
router.get('/admin', run('adminData'));
router.post('/admin/bidders',run('manageBidder'));
router.put('/admin/hosting',run('saveHostingSettings'));
router.put('/admin/settings', run('saveSettings'));
router.post('/admin/sellers/:id', run('reviewSeller'));
router.get('/admin/sellers/:id/bank', run('sellerBank'));
router.post('/admin/sellers/:id/bank', run('verifySellerBank'));
router.post('/admin/proofs/:id', run('reviewProof'));
router.post('/admin/purchases/:id', run('adminPurchase'));
router.post('/admin/refund', run('refundWallet'));
// Durable deadlines are read from MongoDB. Restart recovery handles expired lots without a browser present.
let sweeping = false;
const timer = setInterval(async () => {
  if (sweeping || mongoose.connection.readyState !== 1) return;
  sweeping = true;
  try {
    const expired = await AuctionRoom.find({
      status: 'Live',
      activeDeadline: {
        $lte: new Date()
      }
    }).select('_id').limit(50);
    for (const r of expired) {
      const p = await settleExpired(r._id);
      if (p) void c.emailWinner(p);
    }
    const unsent = await AuctionPurchase.find({
      category:{$ne:'practice'},
      emailQueuedAt: {
        $exists: false
      }
    }).select('user item winningCents category').limit(5);
    for (const p of unsent) await c.emailWinner(p);
    const overdue=await AuctionPurchase.find({category:'open',payment:'Due',deadline:{$lt:new Date()},reminderQueuedAt:{$exists:false}}).select('user category').limit(5);
    for(const p of overdue) await c.remindOverdue(p);
  } catch (e) {
    console.error('Auction expiry check failed:', e.message);
  } finally {
    sweeping = false;
  }
}, 2000);
timer.unref?.();
export default router;
