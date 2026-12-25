<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $doc['document_number'] }} - Return & Closing Report</title>
<style>
  @page { size: A4 portrait; margin: 13mm; }
  body { font-family: DejaVu Sans, sans-serif; font-size: 10px; color: #082e49; line-height: 1.38; margin: 0; }
  table { border-collapse: collapse; width: 100%; }
  .header-border { border-bottom: 2px solid #0a3654; padding-bottom: 10px; margin-bottom: 12px; }
  .meta-box { border: 1px solid #cbe2ee; background: #f4fafe; padding: 9px 10px; margin-bottom: 12px; }
  .th-cell { border: 1px solid #cbe2ee; background: #eef7fc; padding: 5px 6px; font-size: 9px; text-transform: uppercase; color: #3d637a; }
  .td-cell { border: 1px solid #cbe2ee; padding: 5px 6px; vertical-align: middle; }
  .mono { font-family: DejaVu Sans Mono, monospace; }
  .right { text-align: right; }
  .center { text-align: center; }
  .section-title { font-size: 10px; font-weight: bold; text-transform: uppercase; color: #0a3654; margin: 12px 0 5px 0; }
</style>
</head>
<body>
@php
  $company = $doc['company'];
  $order = $doc['order'];
  $customer = $doc['customer'];
  $jobSite = $doc['job_site'] ?? null;
  $summary = $doc['summary'];
@endphp

<div class="header-border">
  <table>
    <tr>
      <td style="width: 60%; vertical-align: top;">
        @if(!empty($media['logo_data_uri']))
          <img src="{{ $media['logo_data_uri'] }}" alt="{{ $company['company_name'] }}" style="max-height: 46px; margin-bottom: 4px;"><br>
        @endif
        <div style="font-size: 14px; font-weight: bold;">{{ $company['company_name'] }}</div>
        <div style="font-size: 9px; color: #557a90;">
          {{ collect([$company['address'] ?? null, $company['phone'] ?? null, $company['email'] ?? null])->filter()->implode(' | ') }}
        </div>
      </td>
      <td style="width: 40%; text-align: right; vertical-align: top;">
        <div style="font-size: 9.5px; color: #0d9488; text-transform: uppercase; font-weight: bold;">Return &amp; Closing Report</div>
        <div class="mono" style="font-size: 15px; font-weight: bold; color: #0a3654;">{{ $doc['document_number'] }}</div>
        <div style="font-size: 9.5px; color: #557a90;">Order: <strong class="mono">{{ $order['order_number'] }}</strong> &middot; {{ $order['status_label'] }}</div>
      </td>
    </tr>
  </table>
</div>

<div class="meta-box">
  <table>
    <tr>
      <td style="width: 50%; vertical-align: top;">
        <div style="font-size: 8.5px; text-transform: uppercase; color: #557a90;">Customer</div>
        <div style="font-size: 11px; font-weight: bold;">{{ $customer['name'] }}</div>
        @if(!empty($customer['phone']))<div>Tel: {{ $customer['phone'] }}</div>@endif
      </td>
      <td style="width: 50%; vertical-align: top;">
        <div style="font-size: 8.5px; text-transform: uppercase; color: #557a90;">Site &amp; Rental Dates</div>
        @if(!empty($jobSite['site_name']))<div style="font-size: 11px; font-weight: bold;">{{ $jobSite['site_name'] }}</div>@endif
        <div>{{ $order['start_date'] }} to {{ $order['expected_return_date'] }}</div>
      </td>
    </tr>
  </table>
</div>

<div class="section-title">Material Return &amp; Condition Reconciliation</div>
<table>
  <thead>
    <tr>
      <th class="th-cell" style="text-align: left;">Material</th>
      <th class="th-cell right">Sent</th>
      <th class="th-cell right">Good</th>
      <th class="th-cell right">Damaged</th>
      <th class="th-cell right">Repair</th>
      <th class="th-cell right">Lost</th>
      <th class="th-cell right">Still Out</th>
    </tr>
  </thead>
  <tbody>
    @foreach($doc['items'] as $row)
      <tr>
        <td class="td-cell"><strong>{{ $row['name'] }}</strong> <span class="mono" style="font-size: 8.5px; color: #557a90;">({{ $row['code'] }})</span></td>
        <td class="td-cell right mono">{{ $row['dispatched_qty'] }}</td>
        <td class="td-cell right mono" style="color: #065f46;">{{ $row['returned_good_qty'] }}</td>
        <td class="td-cell right mono" style="color: #92400e;">{{ $row['damaged_qty'] }}</td>
        <td class="td-cell right mono">{{ $row['under_repair_qty'] }}</td>
        <td class="td-cell right mono" style="color: #be123c;">{{ $row['lost_qty'] }}</td>
        <td class="td-cell right mono"><strong>{{ $row['remaining_out_qty'] }}</strong></td>
      </tr>
    @endforeach
  </tbody>
  <tfoot>
    <tr style="background: #f4fafe; font-weight: bold;">
      <td class="td-cell">TOTALS</td>
      <td class="td-cell right mono">{{ $summary['total_dispatched'] }}</td>
      <td class="td-cell right mono">{{ $summary['total_good'] }}</td>
      <td class="td-cell right mono">{{ $summary['total_damaged'] }}</td>
      <td class="td-cell right mono">{{ $summary['total_under_repair'] }}</td>
      <td class="td-cell right mono">{{ $summary['total_lost'] }}</td>
      <td class="td-cell right mono">{{ $summary['total_remaining_out'] }}</td>
    </tr>
  </tfoot>
</table>

@if(count($doc['inspections']) > 0)
  <div class="section-title">Recorded Return Inspections</div>
  <table>
    <thead>
      <tr>
        <th class="th-cell" style="text-align: left;">Return #</th>
        <th class="th-cell" style="text-align: left;">Date</th>
        <th class="th-cell" style="text-align: left;">Inspector</th>
        <th class="th-cell right">Units Returned</th>
        <th class="th-cell" style="text-align: left;">Notes</th>
      </tr>
    </thead>
    <tbody>
      @foreach($doc['inspections'] as $insp)
        <tr>
          <td class="td-cell mono"><strong>{{ $insp['return_number'] }}</strong></td>
          <td class="td-cell mono">{{ $insp['return_date'] }}</td>
          <td class="td-cell">{{ $insp['inspector_name'] ?? '-' }}</td>
          <td class="td-cell right mono">{{ $insp['total_units'] }}</td>
          <td class="td-cell">{{ $insp['notes'] ?: '-' }}</td>
        </tr>
      @endforeach
    </tbody>
  </table>
@endif

@if(count($doc['supplier_obligations']) > 0)
  <div class="section-title">External Supplier Return Status</div>
  <table>
    <thead>
      <tr>
        <th class="th-cell" style="text-align: left;">Supplier &amp; Material</th>
        <th class="th-cell right">Dispatched</th>
        <th class="th-cell right">From Client</th>
        <th class="th-cell right">To Supplier</th>
        <th class="th-cell">Due Date</th>
        <th class="th-cell">Status</th>
      </tr>
    </thead>
    <tbody>
      @foreach($doc['supplier_obligations'] as $sup)
        <tr>
          <td class="td-cell"><strong>{{ $sup['supplier_name'] }}</strong> &middot; {{ $sup['material_name'] }}</td>
          <td class="td-cell right mono">{{ $sup['dispatched_qty'] }}</td>
          <td class="td-cell right mono">{{ $sup['returned_from_customer_qty'] }}</td>
          <td class="td-cell right mono">{{ $sup['supplier_returned_qty'] }}</td>
          <td class="td-cell mono">{{ $sup['supplier_return_due_date'] ?? '-' }}</td>
          <td class="td-cell">{{ $sup['supplier_status'] }}</td>
        </tr>
      @endforeach
    </tbody>
  </table>
@endif

<table style="margin-top: 18px;">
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
      <div style="font-size: 9px; color: #557a90;">Customer / Site Acknowledgment</div>
      <div style="border-bottom: 1px dashed #9ec6dc; height: 42px; margin-top: 8px;"></div>
    </td>
  </tr>
</table>
</body>
</html>
