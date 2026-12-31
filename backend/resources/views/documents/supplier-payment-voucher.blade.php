<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $doc['document_number'] }} - Supplier Payment Voucher</title>
<style>
  @page { size: A4 portrait; margin: 15mm; }
  body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #082e49; line-height: 1.45; margin: 0; }
  table { border-collapse: collapse; width: 100%; }
  .header { border-bottom: 2px solid #0a3654; padding-bottom: 10px; margin-bottom: 14px; }
  .box { border: 1.5px solid #0a3654; background: #f4fafe; padding: 12px; margin-bottom: 14px; }
  .td-b { border: 1px solid #cbe2ee; padding: 6px 8px; }
  .mono { font-family: DejaVu Sans Mono, monospace; }
</style>
</head>
<body>
@php
  $company = $doc['company'];
  $supplier = $doc['supplier'];
  $payment = $doc['payment'];
@endphp

<div class="header">
  <table>
    <tr>
      <td style="width: 60%; vertical-align: top;">
        @if(!empty($media['logo_data_uri']))
          <img src="{{ $media['logo_data_uri'] }}" alt="{{ $company['company_name'] }}" style="max-height: 48px; margin-bottom: 4px;"><br>
        @endif
        <div style="font-size: 15px; font-weight: bold;">{{ $company['company_name'] }}</div>
        <div style="font-size: 9.5px; color: #557a90;">{{ collect([$company['address'] ?? null, $company['phone'] ?? null, $company['email'] ?? null])->filter()->implode(' | ') }}</div>
      </td>
      <td style="width: 40%; text-align: right; vertical-align: top;">
        <div style="font-size: 10px; color: #0d9488; font-weight: bold; text-transform: uppercase;">Supplier Payment Voucher</div>
        <div class="mono" style="font-size: 17px; font-weight: bold; color: #0a3654;">{{ $doc['document_number'] }}</div>
        <div>Date: <strong class="mono">{{ $doc['payment_date_medium'] }}</strong></div>
      </td>
    </tr>
  </table>
</div>

<div class="box">
  <table style="margin-bottom: 6px;">
    <tr>
      <td style="width: 55%;"><strong>Paid To (Supplier):</strong> {{ $supplier['name'] }}</td>
      <td style="width: 45%; text-align: right;"><strong>Applied To:</strong> <span class="mono">{{ $payment['applied_to'] }}</span></td>
    </tr>
  </table>
  <div style="font-size: 13px; margin-top: 6px;">
    <strong>Amount Paid:</strong>
    <span class="mono" style="font-size: 16px; color: #065f46; font-weight: bold;">
      {{ number_format($payment['amount']) }} {{ $payment['currency'] }}
    </span>
  </div>
  <div style="font-size: 10px; margin-top: 4px;"><strong>In Words:</strong> {{ $payment['amount_in_words'] }}</div>
</div>

<table>
  <tr>
    <td class="td-b" style="width: 40%; background: #eef7fc;"><strong>Payment Method</strong></td>
    <td class="td-b">{{ $payment['payment_method_label'] }}</td>
  </tr>
  <tr>
    <td class="td-b" style="background: #eef7fc;"><strong>Reference / Transaction No.</strong></td>
    <td class="td-b mono">{{ $payment['reference'] ?: '-' }}</td>
  </tr>
  <tr>
    <td class="td-b" style="background: #eef7fc;"><strong>Supplier Contact</strong></td>
    <td class="td-b">{{ collect([$supplier['contact_person'] ?? null, $supplier['phone'] ?? null])->filter()->implode(' | ') ?: '-' }}</td>
  </tr>
  <tr>
    <td class="td-b" style="background: #eef7fc;"><strong>Recorded By</strong></td>
    <td class="td-b">{{ $payment['recorded_by_name'] ?: '-' }}</td>
  </tr>
  @if(!empty($payment['notes']))
  <tr>
    <td class="td-b" style="background: #eef7fc;"><strong>Notes</strong></td>
    <td class="td-b">{{ $payment['notes'] }}</td>
  </tr>
  @endif
</table>

<table style="margin-top: 28px;">
  <tr>
    <td style="width: 50%; vertical-align: bottom;">
      @if(!empty($media['signature_data_uri']))
        <img src="{{ $media['signature_data_uri'] }}" alt="Signature" style="max-height: 44px; margin-bottom: 4px;"><br>
      @endif
      <div style="border-top: 1px solid #0a3654; width: 180px; padding-top: 4px; font-size: 9.5px; color: #557a90;">
        Authorized NEXUS Signature
      </div>
    </td>
    <td style="width: 50%; text-align: right; vertical-align: bottom;">
      @if(!empty($media['stamp_data_uri']))
        <img src="{{ $media['stamp_data_uri'] }}" alt="Company Stamp" style="max-height: 64px;"><br>
      @endif
      <div style="border-top: 1px solid #0a3654; width: 180px; margin-left: auto; padding-top: 4px; font-size: 9.5px; color: #557a90; text-align: left;">
        Supplier / Receiver Acknowledgement
      </div>
    </td>
  </tr>
</table>
</body>
</html>
