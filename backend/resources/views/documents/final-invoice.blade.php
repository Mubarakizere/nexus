<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $doc['document_number'] }} - Final Invoice</title>
<style>
  @page { size: A4 portrait; margin: 13mm; }
  body { font-family: DejaVu Sans, sans-serif; font-size: 10px; color: #000; line-height: 1.38; margin: 0; }
  table { border-collapse: collapse; width: 100%; }
  .header-rule { border-top: 2px solid #000; margin: 8px 0 10px 0; }
  .title { text-align: center; font-size: 14px; font-weight: bold; text-decoration: underline; text-transform: uppercase; margin: 2px 0 8px 0; }
  .box { border: 1.6px solid #000; margin-bottom: 10px; }
  .box-hdr { background: #f8fafc; border-bottom: 1px solid #000; padding: 4px 8px; font-weight: bold; text-transform: uppercase; font-size: 10px; text-align: center; }
  .th-b { border: 1px solid #000; padding: 5px 6px; font-weight: bold; background: #eef7fc; font-size: 9.5px; }
  .td-b { border: 1px solid #000; padding: 5px 6px; vertical-align: middle; }
  .right { text-align: right; }
  .center { text-align: center; }
  .mono { font-family: DejaVu Sans Mono, monospace; }
  .bg-grey { background: #f1f5f9; }
  .words { text-align: center; font-weight: bold; font-size: 10.5px; margin: 8px 0; }
  .badge { display: inline-block; padding: 2px 8px; border: 1px solid #0a3654; font-weight: bold; font-size: 9.5px; text-transform: uppercase; }
</style>
</head>
<body>
@php
  $company = $doc['company'];
  $order = $doc['order'];
  $customer = $doc['customer'];
  $totals = $doc['totals'];
  $terms = $doc['terms'];
@endphp

<table>
  <tr>
    <td style="width: 60%; vertical-align: top;">
      @if(!empty($media['logo_data_uri']))
        <img src="{{ $media['logo_data_uri'] }}" alt="{{ $company['company_name'] }}" style="max-height: 52px; margin-bottom: 4px;"><br>
      @else
        <div style="font-size: 14px; font-weight: bold; color: #082e49;">{{ $company['company_name'] }}</div>
      @endif
      @if(!empty($company['phone']))<div>Tel: {{ $company['phone'] }}</div>@endif
      @if(!empty($company['email']))<div>email: <strong>{{ $company['email'] }}</strong></div>@endif
      @if(!empty($company['tax_id']))<div>TIN: {{ $company['tax_id'] }}</div>@endif
    </td>
    <td style="width: 40%; text-align: right; vertical-align: top;">
      <div style="font-weight: bold;">{{ $doc['city'] }}, {{ $doc['issue_date_medium'] }}</div>
      <div class="mono" style="font-size: 14px; font-weight: bold; color: #0a3654; margin-top: 3px;">{{ $doc['document_number'] }}</div>
      <div style="font-size: 9.5px;">Order: <strong class="mono">{{ $order['order_number'] }}</strong> &middot; <span class="badge">{{ $doc['status_label'] }}</span></div>
      <div style="font-size: 9.5px; margin-top: 2px;">Due Date: <strong class="mono">{{ $doc['due_date'] }}</strong></div>
    </td>
  </tr>
</table>

<div class="header-rule"></div>

<div class="title">FINAL RENTAL INVOICE &amp; STATEMENT</div>

<table style="margin-bottom: 8px;">
  <tr>
    <td style="width: 55%; vertical-align: top;">
      <div><strong>BILL TO:</strong> {{ $customer['name'] }}</div>
      @if(!empty($customer['phone']))<div>Tel: {{ $customer['phone'] }}</div>@endif
      @if(!empty($customer['tax_id']))<div>TIN: {{ $customer['tax_id'] }}</div>@endif
    </td>
    <td style="width: 45%; vertical-align: top; text-align: right;">
      <div>Rental Period: <span class="mono">{{ $order['start_date'] }} to {{ $order['expected_return_date'] }}</span></div>
      @if(!empty($doc['job_site']['site_name']))<div>Site: {{ $doc['job_site']['site_name'] }}</div>@endif
    </td>
  </tr>
</table>

<div class="box">
  <div class="box-hdr">INVOICE CHARGES &amp; SETTLEMENT SUMMARY</div>
  <table>
    <thead>
      <tr>
        <th class="th-b" style="text-align: left; width: 48%;">DESCRIPTION</th>
        <th class="th-b center" style="width: 14%;">QTY</th>
        <th class="th-b center" style="width: 14%;">UNIT PRICE</th>
        <th class="th-b center" style="width: 8%;">DAYS</th>
        <th class="th-b right" style="width: 16%;">TOTAL ({{ $totals['currency'] }})</th>
      </tr>
    </thead>
    <tbody>
      @foreach($doc['invoice_items'] as $item)
        <tr>
          <td class="td-b">{{ $item['description'] }}</td>
          <td class="td-b center mono">{{ number_format($item['quantity'], $item['quantity'] == floor($item['quantity']) ? 0 : 2) }}</td>
          <td class="td-b center mono">{{ number_format($item['unit_price']) }}</td>
          <td class="td-b center mono">{{ $item['duration_days'] }}</td>
          <td class="td-b right mono"><strong>{{ number_format($item['line_total']) }}</strong></td>
        </tr>
      @endforeach
    </tbody>
    <tfoot>
      <tr>
        <td class="td-b" colspan="4">Base Rental Subtotal</td>
        <td class="td-b right mono">{{ number_format($totals['subtotal']) }}</td>
      </tr>
      @if($totals['late_fee'] > 0)
        <tr>
          <td class="td-b" colspan="4">Late / Extension Adjustments</td>
          <td class="td-b right mono">+{{ number_format($totals['late_fee']) }}</td>
        </tr>
      @endif
      @if($totals['delivery_charge'] > 0)
        <tr>
          <td class="td-b" colspan="4">Delivery / Transport Charges</td>
          <td class="td-b right mono">+{{ number_format($totals['delivery_charge']) }}</td>
        </tr>
      @endif
      @if($totals['repair_fee'] > 0)
        <tr>
          <td class="td-b" colspan="4">Damaged Equipment Repair Fees</td>
          <td class="td-b right mono">+{{ number_format($totals['repair_fee']) }}</td>
        </tr>
      @endif
      @if($totals['replacement_fee'] > 0)
        <tr>
          <td class="td-b" colspan="4" style="color: #dc2626;">Lost / Unreturned Equipment Replacement</td>
          <td class="td-b right mono" style="color: #dc2626;">+{{ number_format($totals['replacement_fee']) }}</td>
        </tr>
      @endif
      @if($totals['discount_amount'] > 0)
        <tr>
          <td class="td-b" colspan="4">Discount</td>
          <td class="td-b right mono">-{{ number_format($totals['discount_amount']) }}</td>
        </tr>
      @endif
      @if($totals['tax_amount'] > 0)
        <tr>
          <td class="td-b" colspan="4">Tax ({{ $totals['tax_rate'] }}%)</td>
          <td class="td-b right mono">+{{ number_format($totals['tax_amount']) }}</td>
        </tr>
      @endif
      @if($totals['deposit_applied'] > 0)
        <tr>
          <td class="td-b" colspan="4" style="color: #0f766e;">Less Security Deposit Applied</td>
          <td class="td-b right mono" style="color: #0f766e;">-{{ number_format($totals['deposit_applied']) }}</td>
        </tr>
      @endif
      <tr>
        <td class="td-b bg-grey" colspan="4"><strong>NET INVOICE TOTAL ({{ $totals['currency'] }})</strong></td>
        <td class="td-b bg-grey right mono"><strong>{{ number_format($totals['total_amount']) }}</strong></td>
      </tr>
      <tr>
        <td class="td-b" colspan="4">Total Paid To Date</td>
        <td class="td-b right mono" style="color: #065f46;"><strong>-{{ number_format($totals['paid_amount']) }}</strong></td>
      </tr>
      <tr>
        <td class="td-b bg-grey" colspan="4"><strong>BALANCE DUE ({{ $totals['currency'] }})</strong></td>
        <td class="td-b bg-grey right mono"><strong>{{ number_format($totals['balance_due']) }} {{ $totals['currency'] }}</strong></td>
      </tr>
    </tfoot>
  </table>
</div>

<div class="words">{{ $totals['amount_in_words'] }}</div>

@if(count($doc['payments']) > 0)
  <div class="box">
    <div class="box-hdr">RECORDED PAYMENTS</div>
    <table>
      <thead>
        <tr>
          <th class="th-b" style="text-align: left;">Receipt #</th>
          <th class="th-b" style="text-align: left;">Date</th>
          <th class="th-b" style="text-align: left;">Method &amp; Ref</th>
          <th class="th-b right">Amount ({{ $totals['currency'] }})</th>
        </tr>
      </thead>
      <tbody>
        @foreach($doc['payments'] as $pay)
          <tr>
            <td class="td-b mono"><strong>{{ $pay['receipt_number'] }}</strong></td>
            <td class="td-b mono">{{ $pay['payment_date'] }}</td>
            <td class="td-b">{{ $pay['payment_method_label'] }}@if(!empty($pay['reference_no'])) &middot; {{ $pay['reference_no'] }} @endif</td>
            <td class="td-b right mono">{{ number_format($pay['amount']) }}</td>
          </tr>
        @endforeach
      </tbody>
    </table>
  </div>
@endif

@if(count($terms['payment_accounts']) > 0)
  <div style="margin-bottom: 10px; font-size: 9.5px;">
    <strong>Payment Accounts:</strong>
    @foreach($terms['payment_accounts'] as $acc)
      <div>&bull; <strong>{{ $acc['channel'] }}</strong>: <span class="mono">{{ $acc['account_number'] }}</span> ({{ $acc['account_name'] }})</div>
    @endforeach
  </div>
@endif

<table style="margin-top: 12px;">
  <tr>
    <td style="width: 55%; vertical-align: top;">
      <div><strong>{{ $company['company_name'] }}</strong></div>
      <div style="margin-top: 4px;">
        @if(!empty($media['signature_data_uri']))
          <img src="{{ $media['signature_data_uri'] }}" alt="Signature" style="max-height: 52px; margin-right: 6px;">
        @endif
        @if(!empty($media['stamp_data_uri']))
          <img src="{{ $media['stamp_data_uri'] }}" alt="Stamp" style="max-height: 70px;">
        @endif
      </div>
    </td>
    <td style="width: 45%; vertical-align: top;">
      <div><strong>Client Acknowledgment:</strong> {{ $customer['name'] }}</div>
      <div style="border-bottom: 1px dashed #64748b; height: 42px; margin-top: 8px;"></div>
    </td>
  </tr>
</table>
</body>
</html>
