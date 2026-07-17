const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: +process.env.SMTP_PORT || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

async function sendFineEmail({ to, name, items, totalFine }) {
  const rows = items
    .map(
      (i) =>
        `<tr>
          <td style="padding:6px 10px;border:1px solid #ddd">${i.title}</td>
          <td style="padding:6px 10px;border:1px solid #ddd">${new Date(i.due_date).toLocaleDateString()}</td>
          <td style="padding:6px 10px;border:1px solid #ddd">${i.days_overdue} days</td>
          <td style="padding:6px 10px;border:1px solid #ddd">₹${Number(i.fine).toFixed(2)}</td>
        </tr>`
    )
    .join('');

  const html = `
    <div style="font-family:sans-serif;max-width:560px;margin:0 auto">
      <h2 style="color:#1e3a5f">Library Fine Reminder</h2>
      <p>Hi ${name},</p>
      <p>You have outstanding fines on the following book(s):</p>
      <table style="border-collapse:collapse;width:100%">
        <thead>
          <tr style="background:#f0f4f8">
            <th style="padding:6px 10px;border:1px solid #ddd;text-align:left">Book</th>
            <th style="padding:6px 10px;border:1px solid #ddd;text-align:left">Due Date</th>
            <th style="padding:6px 10px;border:1px solid #ddd;text-align:left">Overdue</th>
            <th style="padding:6px 10px;border:1px solid #ddd;text-align:left">Fine</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="font-weight:bold;margin-top:16px">Total due: ₹${Number(totalFine).toFixed(2)}</p>
      <p>Please return the book(s) and clear your fine at the library desk.</p>
      <p style="color:#888;font-size:12px;margin-top:24px">Automated message — Campus Library System</p>
    </div>
  `;

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject: `Library fine reminder — ₹${Number(totalFine).toFixed(2)} due`,
    html,
  });
}

module.exports = { transporter, sendFineEmail };