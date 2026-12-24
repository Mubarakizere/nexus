<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $doc['document_number'] }} - DELIVERY NOTE</title>
<style>
  @page { size: A4 landscape; margin: 10mm 12mm; }
  body { font-family: DejaVu Sans, sans-serif; font-size: 9.5px; color: #000; line-height: 1.3; margin: 0; }
  table { border-collapse: collapse; width: 100%; }
  .title { text-align: center; font-size: 14px; font-weight: bold; text-decoration: underline; text-transform: uppercase; letter-spacing: 0.5px; margin: 4px 0 8px 0; }
  .dn-table { border: 2px solid #000; }
  .dn-table th, .dn-table td { border: 1px solid #000; padding: 4px 5px; text-align: center; vertical-align: middle; }
  .super-hdr { background: #cbdcf0; font-weight: bold; text-transform: uppercase; font-size: 9.5px; }
  .blue-hdr { background: #1d4ed8; color: #fff; font-weight: bold; font-size: 9px; line-height: 1.2; }
  .mono { font-family: DejaVu Sans Mono, monospace; }
  .fill-partial { background: #c6efce; color: #006100; font-weight: bold; }
  .fill-complete { background: #ffeb9c; color: #9c6500; font-weight: bold; }
  .fill-final { background: #d9e2f3; font-weight: bold; }
  .fill-temp { background: #fce4d6; font-weight: bold; }
</style>
</head>
<body>
@php
  $company = $doc['company'];
  $customer = $doc['customer'];
  $jobSite = $doc['job_site'] ?? null;
  $logistics = $doc['logistics'];
  $rows = $doc['delivery_rows'] ?? [];
@endphp

<table style="margin-bottom: 6px;">
  <tr>
    <td style="width: 60%; vertical-align: top;">
      @if(!empty($media['logo_data_uri']))
        <img src="{{ $media['logo_data_uri'] }}" alt="{{ $company['company_name'] }}" style="max-height: 46px; margin-bottom: 4px;"><br>
      @else
        <div style="font-size: 13px; font-weight: bold; color: #082e49;">{{ $company['company_name'] }}</div>
      @endif
      <div>E-mail: <span style="color: #1d4ed8; text-decoration: underline;">{{ $company['email'] ?? '-' }}</span></div>
      <div>Date: <span style="color: #1d4ed8; text-decoration: underline;">{{ $doc['dispatch_date_long'] }}</span></div>
      <div>Tel: {{ $company['phone'] ?? '-' }}</div>
    </td>
    <td style="width: 40%; text-align: right; vertical-align: top;">
      <div style="font-weight: bold;">{{ $doc['city'] }}, {{ $doc['dispatch_date_medium'] }}</div>
      <div class="mono" style="font-size: 9px; color: #475569;">{{ $doc['document_number'] }} &middot; {{ $doc['dispatch_number'] }} &middot; {{ $doc['order']['order_number'] }}</div>
    </td>
  </tr>
</table>

<table style="margin-bottom: 4px;">
  <tr>
    <td style="width: 62%; vertical-align: top;">
      <div><strong>CLIENT :</strong> {{ $customer['name'] }}</div>
      <div><strong>DESTINATION:</strong> {{ $logistics['destination'] ?: '-' }}</div>
      <div><strong>PROJECT AND PLOT No.:</strong> {{ $logistics['project_plot_no'] ?? ($jobSite['site_name'] ?? '-') }}</div>
    </td>
    <td style="width: 38%; text-align: right; vertical-align: bottom; font-weight: bold;">
      {{ $logistics['notes'] ?? '' }}
    </td>
  </tr>
</table>

<div class="title">DELIVERY NOTE</div>

<table class="dn-table">
  <thead>
    <tr>
      <th colspan="8" style="background: #fff;"></th>
      <th colspan="2" class="super-hdr">CURRENT BALANCE</th>
      <th style="background: #fff;"></th>
    </tr>
    <tr class="blue-hdr">
      <th style="width: 4%;">No.</th>
      <th style="width: 14%;">Product</th>
      <th style="width: 8%;">Picture</th>
      <th style="width: 18%;">Specification (MM)</th>
      <th style="width: 8%;">Quantity<br>(PCS)</th>
      <th style="width: 8%;">Received<br>(Pcs)</th>
      <th style="width: 8%;">GATEPASS<br>Quantity<br>(Pcs)</th>
      <th style="width: 8%;">TOTAL<br>OWNED BY<br>{{ $customer['short_name'] }}</th>
      <th style="width: 8%;">RETURNED<br>(Pcs)</th>
      <th style="width: 8%;">REMAINING</th>
      <th style="width: 8%;">THIS DELIVERY<br>({{ $doc['dispatch_short_tag'] }})</th>
    </tr>
  </thead>
  <tbody>
    @foreach($rows as $row)
      @php
        $matId = $row['material_id'];
        $picUri = $media['material_photos'][$matId] ?? null;
      @endphp
      <tr>
        <td><strong>{{ $row['line_no'] }}</strong></td>
        <td style="font-weight: bold;">{{ $row['name'] }}</td>
        <td>
          @if(!empty($picUri))
            <img src="{{ $picUri }}" alt="{{ $row['name'] }}" style="max-height: 36px; max-width: 52px;">
          @else
            <span style="color: #94a3b8;">-</span>
          @endif
        </td>
        <td style="white-space: pre-line;">{{ $row['specifications'] ?: $row['unit'] }}</td>
        <td class="mono">{{ $row['ordered_qty'] }}</td>
        <td class="mono {{ $row['balance_status'] === 'partial' ? 'fill-partial' : 'fill-complete' }}">{{ $row['dispatched_cumulative_qty'] }}</td>
        <td class="mono">{{ $row['gatepass_variance_qty'] }}</td>
        <td class="mono">{{ $row['total_owned_qty'] }}</td>
        <td class="mono">{{ $row['returned_qty'] }}</td>
        <td class="mono fill-final">{{ $row['remaining_final_qty'] }}</td>
        <td class="mono fill-temp">{{ $row['this_dispatch_qty'] }}</td>
      </tr>
    @endforeach
  </tbody>
</table>

<table style="margin-top: 10px;">
  <tr>
    <td style="width: 36%; vertical-align: top;">
      <div><strong>DRIVER'S NAME :</strong> <span style="text-transform: uppercase;">{{ $logistics['driver_name'] }}</span></div>
      <div><strong>TEL:</strong> <span class="mono">{{ $logistics['driver_phone'] ?: '-' }}</span></div>
      <div><strong>PLATE NUMBER:</strong> <strong class="mono" style="text-transform: uppercase;">{{ $logistics['vehicle_plate'] ?: '-' }}</strong></div>
    </td>
    <td style="width: 36%; vertical-align: top;">
      <div>Tenant Details ( if Available)</div>
      <div><strong>{{ $logistics['receiver_name'] ?: ($customer['contact_person'] ?: $customer['name']) }}</strong></div>
      <div class="mono"><strong>TEL: {{ $jobSite['phone'] ?? ($customer['phone'] ?? '-') }}</strong></div>
      @if(!empty($media['receiver_signature_data_uri']))
        <div style="margin-top: 4px;"><img src="{{ $media['receiver_signature_data_uri'] }}" alt="Receiver Signature" style="max-height: 44px;"></div>
      @endif
    </td>
    <td style="width: 28%; vertical-align: top; text-align: right;">
      <table style="width: 170px; margin-left: auto; border: 1px solid #000;">
        <tr>
          <td style="width: 55px; height: 18px; border: 1px solid #000; background: #fce4d6;"></td>
          <td style="border: 1px solid #000; padding: 2px 6px; font-weight: bold; font-size: 8.5px;">TEMPORALLY</td>
        </tr>
        <tr>
          <td style="width: 55px; height: 18px; border: 1px solid #000; background: #d9e2f3;"></td>
          <td style="border: 1px solid #000; padding: 2px 6px; font-weight: bold; font-size: 8.5px;">FINAL</td>
        </tr>
      </table>
    </td>
  </tr>
</table>

<div style="margin-top: 10px;">
  <div><strong>OWNER:</strong> <span style="text-transform: uppercase;">{{ $company['company_name'] }}</span></div>
  <div style="margin-top: 4px;">
    @if(!empty($media['stamp_data_uri']))
      <img src="{{ $media['stamp_data_uri'] }}" alt="Stamp" style="max-height: 70px; vertical-align: middle; margin-right: 6px;">
    @endif
    @if(!empty($media['signature_data_uri']))
      <img src="{{ $media['signature_data_uri'] }}" alt="Signature" style="max-height: 54px; vertical-align: middle;">
    @endif
  </div>
  @if(!empty($company['authorized_signatory_name']))
    <div style="margin-top: 2px;">{{ $company['authorized_signatory_name'] }}</div>
  @endif
</div>
</body>
</html>
