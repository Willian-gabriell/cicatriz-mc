const express = require('express');
const router = express.Router();
const boletosService = require('./boletos.service');

// Asaas Webhook - no auth required (uses webhook token)
router.post('/webhooks/asaas', async (req, res) => {
  try {
    const webhookToken = process.env.ASAAS_WEBHOOK_TOKEN;

    // Verify webhook token
    if (webhookToken && req.headers['asaas-access-token'] !== webhookToken) {
      console.warn('Invalid webhook token received');
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { event, payment } = req.body;

    console.log(`Asaas webhook: ${event}`, payment?.id);

    switch (event) {
      case 'PAYMENT_RECEIVED':
      case 'PAYMENT_CONFIRMED':
        if (payment) {
          await boletosService.confirmPayment(payment.id, {
            paymentDate: payment.paymentDate || payment.confirmedDate,
            billingType: payment.billingType,
            invoiceUrl: payment.invoiceUrl
          });
          console.log(`Payment confirmed: ${payment.id}`);
        }
        break;

      case 'PAYMENT_OVERDUE':
        if (payment) {
          const db = require('../../config/database');
          await db.query(
            `UPDATE contributions SET payment_status = 'atrasado' WHERE asaas_payment_id = $1`,
            [payment.id]
          );
          console.log(`Payment overdue: ${payment.id}`);
        }
        break;

      case 'PAYMENT_DELETED':
      case 'PAYMENT_REFUNDED':
        if (payment) {
          const db = require('../../config/database');
          await db.query(
            `UPDATE contributions SET payment_status = 'cancelado' WHERE asaas_payment_id = $1`,
            [payment.id]
          );
          console.log(`Payment cancelled/refunded: ${payment.id}`);
        }
        break;

      default:
        console.log(`Unhandled webhook event: ${event}`);
    }

    res.status(200).json({ received: true });
  } catch (err) {
    console.error('Webhook error:', err);
    res.status(500).json({ error: 'Internal error' });
  }
});

module.exports = router;
