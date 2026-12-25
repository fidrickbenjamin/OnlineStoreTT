import * as mobanking from '../services/mobanking.js';
import catchAsyncErrors from '../middlewares/catchAsyncErrors.js';
import {limit} from '../hubs/limits.js';
import {startGuard} from '../services/paymentGateways.js';
import express from "express";
import { processFiservPayment } from "../controllers/fiservController.js";
import { createPayPalOrder, capturePayPalOrder, handlePayPalWebhook, checkPayPalPayment } from "../controllers/paypalController.js";
import paymentReadiness from "../middlewares/paymentReadiness.js";
const router = express.Router();

import { isAuthenticatedUser} from "../middlewares/auth.js";
import {
  stripeCheckoutSession,
  stripeWebhook,
  createShopdmPayCheckout,
  shopdmPayWebhook,
} from "../controllers/paymentControllers.js";

const bankPath='/payment/mobanking/:scope/:id';
router.get(bankPath,isAuthenticatedUser,limit('mobanking-status',60,60000),catchAsyncErrors(mobanking.getState));
router.post(`${bankPath}/start`,isAuthenticatedUser,limit('mobanking-start',20,60000),catchAsyncErrors(mobanking.start));
router.post(`${bankPath}/transferred`,isAuthenticatedUser,limit('mobanking-transferred',12,60000),catchAsyncErrors(mobanking.transferred));
router.post(`${bankPath}/draft`,isAuthenticatedUser,limit('mobanking-uploads',20,3600000),catchAsyncErrors(mobanking.draft));
router.patch(`${bankPath}/draft`,isAuthenticatedUser,limit('mobanking-draft-edit',30,60000),catchAsyncErrors(mobanking.editDraft));
router.post(`${bankPath}/submit`,isAuthenticatedUser,limit('mobanking-submit',15,60000),catchAsyncErrors(mobanking.submit));
router.get(`${bankPath}/receipts/:evidence`,isAuthenticatedUser,limit('mobanking-views',60,60000),catchAsyncErrors(mobanking.streamReceipt));

router.route("/payment/checkout_session").post(isAuthenticatedUser, stripeCheckoutSession);
router.route("/payment/webhook").post(stripeWebhook);
router.route("/payment/shopdm-checkout").post(isAuthenticatedUser, startGuard('ShopdmPay'), paymentReadiness, createShopdmPayCheckout);
router.route("/payment/shopdm-webhook").post(shopdmPayWebhook);

// POST /api/v2/payment/fiserv
router.route("/payment/fiserv").post(isAuthenticatedUser, processFiservPayment);

router.route("/payment/paypal/create-order").post(isAuthenticatedUser, limit('retail-paypal-create',12,60000), startGuard('PayPal'), paymentReadiness, createPayPalOrder);
router.route("/payment/paypal/capture/:orderId").post(isAuthenticatedUser, limit('retail-paypal-capture',12,60000), capturePayPalOrder);
router.route("/payment/paypal/status/:orderId").post(isAuthenticatedUser, limit('retail-paypal-status',30,60000), checkPayPalPayment);
router.route("/payment/paypal-webhook").post(handlePayPalWebhook);

export default router;
