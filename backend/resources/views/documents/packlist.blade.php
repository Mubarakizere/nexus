<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $doc['document_number'] }} - Consolidated Packlist</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: DejaVu Sans, sans-serif; font-size: 10.5px; color: #082e49; line-height: 1.4; margin: 0; }
  table { border-collapse: collapse; width: 100%; }
  .header-border { border-bottom: 2px solid #0a3654; padding-bottom: 10px; margin-bottom: 12px; }
  .meta-box { border: 1px solid #cbe2ee; background: #f4fafe; padding: 10px; margin-bottom: 12px; }
  .th-cell { border: 1px solid #cbe2ee; background: #eef7fc; padding: 6px 8px; text-align: left; font-size: 10px; text-transform: uppercase; color: #3d637a; }
  .td-cell { border: 1px solid #e1f0f8; padding: 6px 8px; vertical-align: top; }
  .mono { font-family: DejaVu Sans Mono, monospace; }
  .summary-box { border: 1px solid #cbe2ee; background: #f4fafe; padding: 8px 10px; margin-top: 12px; font-size: 10px; }
</style>
</head>
<body>
@php
  $company = $doc['company'];
  $order = $doc['order'];
  $customer = $doc['customer'];
  $jobSite = $doc['job_site'] ?? null;
@endphp

<div class="header-border">
  <table>
    <tr>
      <td style="width: 60%; vertical-align: top;">
        @if(!empty($media['logo_data_uri']))
          <img src="{{ $media['logo_data_uri'] }}" alt="{{ $company['company_name'] }}" style="max-height: 48px; margin-bottom: 4px;"><br>
        @endif
        <div style="font-size: 15px; font-weight: bold;">{{ $company['company_name'] }}</div>
        <div style="font-size: 9.5px; color: #557a90;">
          {{ collect([$company['address'] ?? null, $company['phone'] ?? null, $company['email'] ?? null])->filter()->implode(' | ') }}
        </div>
      </td>
      <td style="width: 40%; text-align: right; vertical-align: top;">
        <div style="font-size: 10px; color: #0d9488; text-transform: uppercase; font-weight: bold;">Consolidated Packlist</div>
        <div class="mono" style="font-size: 16px; font-weight: bold; color: #0a3654;">{{ $doc['document_number'] }}</div>
        <div style="font-size: 10px; color: #557a90;">Order: <strong class="mono">{{ $order['order_number'] }}</strong></div>
      </td>
    </tr>
  </table>
</div>

<div class="meta-box">
  <table>
    <tr>
      <td style="width: 50%; vertical-align: top; padding-right: 10px;">
        <div style="font-size: 9px; text-transform: uppercase; color: #557a90;">Customer</div>
        <div style="font-size: 12px; font-weight: bold;">{{ $customer['name'] }}</div>
        @if(!empty($customer['contact_person']))<div>Attn: {{ $customer['contact_person'] }}</div>@endif
        @if(!empty($customer['phone']))<div>Tel: {{ $customer['phone'] }}</div>@endif
      </td>
      <td style="width: 50%; vertical-align: top;">
        <div style="font-size: 9px; text-transform: uppercase; color: #557a90;">Job Site &amp; Rental Window</div>
        @if(!empty($jobSite['site_name']))<div style="font-size: 12px; font-weight: bold;">{{ $jobSite['site_name'] }}</div>@endif
        @if(!empty($jobSite['address']))<div>{{ $jobSite['address'] }}</div>@endif
        <div>{{ $order['start_date'] }} to {{ $order['expected_return_date'] }}</div>
        @if(!empty($jobSite['delivery_notes']))<div style="color: #0f766e;">Note: {{ $jobSite['delivery_notes'] }}</div>@endif
      </td>
    </tr>
  </table>
</div>

<table>
  <thead>
    <tr>
      <th class="th-cell" style="width: 42%;">Material &amp; Specs</th>
      <th class="th-cell" style="width: 34%;">Consolidated Sources</th>
      <th class="th-cell" style="width: 12%; text-align: right;">Total Qty</th>
      <th class="th-cell" style="width: 12%; text-align: right;">Dispatched</th>
    </tr>
  </thead>
  <tbody>
    @foreach($doc['items'] as $item)
      <tr>
        <td class="td-cell">
          <strong>{{ $item['name'] }} ({{ $item['code'] }})</strong>
          @if(!empty($item['specifications']))
            <div style="font-size: 9.5px; color: #557a90;">{{ $item['specifications'] }}</div>
          @endif
        </td>
        <td class="td-cell" style="font-size: 9.5px; color: #3d637a;">
          @if(empty($item['sources']))
            Unallocated
          @else
            @foreach($item['sources'] as $src)
              <div>{{ $src['origin'] }}: <strong class="mono">{{ $src['quantity'] }}</strong></div>
            @endforeach
          @endif
        </td>
        <td class="td-cell text-right mono" style="text-align: right; font-weight: bold;">{{ $item['total_qty'] }} {{ $item['unit'] }}</td>
        <td class="td-cell text-right mono" style="text-align: right;">{{ $item['dispatched_qty'] }}</td>
      </tr>
    @endforeach
  </tbody>
</table>

<div class="summary-box">
  <table>
    <tr>
      <td>
        Line items: <strong class="mono">{{ $doc['summary']['total_line_items'] }}</strong> &middot;
        Total Units: <strong class="mono">{{ $doc['summary']['total_units'] }}</strong> &middot;
        Est. Weight: <strong class="mono">{{ $doc['summary']['total_weight_kg'] }} kg</strong>
      </td>
      <td style="text-align: right; color: #0f766e; font-weight: bold;">
        OPERATIONAL PACKLIST &middot; NO PRICING DISPLAYED
      </td>
    </tr>
  </table>
</div>
</body>
</html>
