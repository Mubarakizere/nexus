<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $doc['document_number'] }} - Payment Receipt</title>
<style>
  @page { size: A4 portrait; margin: 15mm; }
  body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #082e49; line-height: 1.45; margin: 0; }
  table { border-collapse: collapse; width: 100%; }
  .header { border-bottom: 2px solid #0a3654; padding-bottom: 10px; margin-bottom: 14px; }
  .box { border: 1.5px solid #0a3654; background: #f4fafe; padding: 12px; margin-bottom: 14px; }
  .td-b { border: 1px solid #cbe2ee; padding: 6px 8px; }
  .mono { font-family: DejaVu Sans Mono, monospace; }
  .right { text-align: right; }
</style>
</head>
<body>
@php
  $company = $doc['company'];
  $customer = $doc['customer'];
  $invoice = $doc['invoice'];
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
        <div style="font-size: 10px; color: #0d9488; font-weight: bold; text-transform: uppercase;">Official Payment Receipt</div>
        <div class="mono" style="font-size: 17px; font-weight: bold; color: #0a3654;">{{ $doc['document_number'] }}</div>
        <div>Date: <strong class="mono">{{ $doc['payment_date_medium'] }}</strong></div>
      </td>
    </tr>
  </table>
</div>

<div class="box">
  <table style="margin-bottom: 6px;">
    <tr>
      <td style="width: 55%;"><strong>Received From:</strong> {{ $customer['name'] }}</td>
      <td style="width: 45%; text-align: right;"><strong>Invoice #:</strong> <span class="mono">{{ $invoice['invoice_number'] }}</span> ({{ $invoice['order_number'] }})</td>
    </tr>
  </table>
  <div style="font-size: 13px; margin-top: 6px;">
    <strong>Amount Received:</strong>
    <span class="mono" style="font-size: 16px; color: #065f46; font-weight: bold;">
      {{ number_format($payment['amount']) }} {{ $invoice['currency'] }}
    </span>
  </div>
  <div style="font-size: 10px; margin-top: 4px;"><strong>In Words:</strong> {{ $payment['amount_in_words'] }}</div>
</div>

<table>
  <tr>
    <td class="td-b" style="width: 40%; background: #eef7fc;"><strong>Payment Method</strong></td>
    <td class="td-b">{{ $payment['payment_method_label'] }}@if(!empty($payment['payment_account_label'])) ({{ $payment['payment_account_label'] }}) @endif</td>
  </tr>
  <tr>
    <td class="td-b" style="background: #eef7fc;"><strong>Reference / Transaction No.</strong></td>
    <td class="td-b mono">{{ $payment['reference_no'] ?: '-' }}</td>
  </tr>
  <tr>
    <td class="td-b" style="background: #eef7fc;"><strong>Invoice Total</strong></td>
    <td class="td-b mono">{{ number_format($invoice['total_amount']) }} {{ $invoice['currency'] }}</td>
  </tr>
  <tr>
    <td class="td-b" style="background: #eef7fc;"><strong>Cumulative Paid</strong></td>
    <td class="td-b mono">{{ number_format($invoice['paid_amount']) }} {{ $invoice['currency'] }}</td>
  </tr>
  <tr>
    <td class="td-b" style="background: #eef7fc;"><strong>Remaining Balance Due</strong></td>
    <td class="td-b mono"><strong>{{ number_format($invoice['balance_due']) }} {{ $invoice['currency'] }}</strong> ({{ $invoice['status_label'] }})</td>
  </tr>
  @if(!empty($payment['notes']))
    <tr>
      <td class="td-b" style="background: #eef7fc;"><strong>Notes</strong></td>
      <td class="td-b">{{ $payment['notes'] }}</td>
    </tr>
  @endif
</table>

<table style="margin-top: 24px;">
  <tr>
    <td style="width: 55%; vertical-align: top;">
      <div><strong>Received By:</strong> {{ $payment['recorder_name'] ?? $company['company_name'] }}</div>
      <div style="margin-top: 6px;">
        @if(!empty($media['signature_data_uri']))
          <img src="{{ $media['signature_data_uri'] }}" alt="Signature" style="max-height: 52px; margin-right: 8px;">
        @endif
        @if(!empty($media['stamp_data_uri']))
          <img src="{{ $media['stamp_data_uri'] }}" alt="Stamp" style="max-height: 70px;">
        @endif
      </div>
    </td>
    <td style="width: 45%; vertical-align: top;">
      <div><strong>Payer / Customer Signature</strong></div>
      <div style="border-bottom: 1px dashed #9ec6dc; height: 48px; margin-top: 10px;"></div>
    </td>
  </tr>
</table>
</body>
</html>
