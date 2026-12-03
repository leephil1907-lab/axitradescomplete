import { Request, Response } from 'express';
import { sendEmail, EMAIL_TEMPLATES } from '../email';

export async function handleSendEmail(req: Request, res: Response) {
  try {
    const { to, template, variables, subject: customSubject, body: customBody } = req.body;

    if (!to) {
      return res.status(400).json({ error: 'Recipient email is required' });
    }

    if (template && EMAIL_TEMPLATES[template]) {
      const result = await sendEmail(to, template, variables || {});
      return res.status(200).json({ success: true, id: result?.id || 'sent', message: `Email sent to ${to}` });
    }

    if (customSubject && customBody) {
      const resend = (await import('resend')).Resend;
      const client = new resend(process.env.RESEND_API_KEY);
      const result = await client.emails.send({
        from: process.env.RESEND_FROM_EMAIL || 'no-reply@axitrades.com',
        to,
        subject: customSubject,
        html: customBody.replace(/\n/g, '<br>'),
      });
      return res.status(200).json({ success: true, id: result?.id || 'sent', message: `Email sent to ${to}` });
    }

    return res.status(400).json({ error: 'Either template or subject+body is required' });
  } catch (error: any) {
    console.error('Email send error:', error);
    return res.status(500).json({ error: error.message || 'Failed to send email' });
  }
}

export function getEmailTemplates(_req: Request, res: Response) {
  return res.status(200).json({ templates: EMAIL_TEMPLATES });
}