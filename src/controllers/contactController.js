import { inquiryPrefix } from '../services/deliveries.js';
import nodemailer from 'nodemailer';
import { config } from '../config/index.js';

const smtp = config.smtp;
const transporter = smtp.host && smtp.user && smtp.pass ? nodemailer.createTransport({
  host: smtp.host, port: smtp.port, secure: smtp.secure,
  auth: { user: smtp.user, pass: smtp.pass },
  connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000
}) : null;

export function mailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() || transporter);
}

async function notify({ name, email, subject, message }) {
  const mail = {
    to: smtp.receiverEmail,
    subject: (inquiryPrefix + subject).replace(/[\r\n]+/g, ' '),
    text: [name, email, '', message].join('\n')
  };
  const key = process.env.RESEND_API_KEY?.trim();
  if (key) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', redirect: 'error',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({
        ...mail, from: process.env.CONTACT_FROM_EMAIL || 'Rahul Portfolio <onboarding@resend.dev>',
        reply_to: email
      })
    });
    if (!response.ok) throw Object.assign(new Error('Mail API rejected submission'), {status: response.status});
    return Boolean((await response.json()).id);
  }
  const result = await transporter.sendMail({
    ...mail, from: { name: 'Rahul Portfolio', address: smtp.user }, replyTo: email
  });
  return Boolean(result.accepted?.length);
}

export async function submitContactForm(req, res) {
  let accepted = false;
  if (mailConfigured()) {
    try {
      accepted = await notify({
        name: req.body.name.trim(), email: req.sanitizedData.email,
        subject: req.body.subject?.trim() || 'General inquiry', message: req.body.message.trim()
      });
    } catch (err) {
      console.error('[CONTACT] Mail submission failed', err.cause?.code || err.code || err.name, err.status || '');
    }
  }
  if (!accepted) {
    return res.status(503).json({
      success: false,
      error: 'Delivery could not be confirmed. Your message is still here. Please try again later.'
    });
  }
  return res.status(201).json({
    success: true,
    message: 'Your message was accepted for email delivery.',
    data: { emailNotificationDispatched: true }
  });
}
