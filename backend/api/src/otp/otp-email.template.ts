export function otpEmailHtml(code: string): string {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>ZeDI Verification Code</title></head>
<body style="font-family: Manrope, sans-serif; background: #FCFAF5; margin: 0; padding: 32px;">
  <div style="max-width: 480px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 40px; border: 1px solid #D0D5DD;">
    <h1 style="font-family: Sora, sans-serif; color: #101828; font-size: 24px; margin: 0 0 8px;">Your verification code</h1>
    <p style="color: #475467; font-size: 15px; margin: 0 0 32px;">
      Use the code below to verify your ZeDI account. It expires in 5 minutes.
    </p>
    <div style="background: #F2F4F7; border-radius: 8px; padding: 24px; text-align: center; margin-bottom: 32px;">
      <span style="font-family: 'IBM Plex Sans', monospace; font-size: 36px; font-weight: 700; letter-spacing: 8px; color: #101828;">
        ${code}
      </span>
    </div>
    <p style="color: #475467; font-size: 13px; margin: 0;">
      Never share this code with anyone. ZeDI will never ask for your code by phone or chat.
    </p>
  </div>
</body>
</html>`.trim();
}
