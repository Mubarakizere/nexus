<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $subjectLine }}</title>
</head>
<body style="font-family: Arial, Helvetica, sans-serif; font-size: 14px; color: #082e49; background: #f4fafe; margin: 0; padding: 24px;">
  <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #cbe2ee; border-radius: 10px; padding: 24px;">
    <div style="border-bottom: 2px solid #0a3654; padding-bottom: 12px; margin-bottom: 16px;">
      <h2 style="margin: 0; font-size: 18px; color: #0a3654;">{{ $companyName }}</h2>
      <p style="margin: 4px 0 0 0; font-size: 12px; color: #557a90;">{{ $documentLabel }} &middot; {{ $documentNumber }}</p>
    </div>

    <div style="white-space: pre-line; line-height: 1.55; color: #1e293b;">{{ $bodyMessage }}</div>

    @if(!empty($pdfFilename))
      <div style="margin-top: 20px; padding-top: 12px; border-top: 1px solid #e1f0f8; font-size: 12px; color: #557a90;">
        The official PDF copy ({{ $pdfFilename }}) is attached to this email.
      </div>
    @endif
  </div>
</body>
</html>
