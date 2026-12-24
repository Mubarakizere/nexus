<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $doc['document_number'] }} - {{ $doc['title'] }}</title>
<style>
  @page { size: A4 portrait; margin: 14mm 14mm 14mm 14mm; }
  body { font-family: DejaVu Sans, sans-serif; font-size: 10.5px; color: #000; line-height: 1.38; margin: 0; }
  table { border-collapse: collapse; width: 100%; }
  .header-rule { border-top: 2px solid #000; margin: 8px 0 12px 0; }
  .title { text-align: center; font-size: 14px; font-weight: bold; text-decoration: underline; text-transform: uppercase; letter-spacing: 0.4px; margin: 4px 0 8px 0; }
  .subtitle { font-size: 11px; font-weight: bold; text-transform: uppercase; margin: 0 0 8px 0; }
  .box { border: 1.6px solid #000; margin-bottom: 10px; }
  .box-header { text-align: center; font-weight: bold; text-transform: uppercase; padding: 4px 8px; border-bottom: 1px solid #000; font-size: 10.5px; }
  .td-b { border: 1px solid #000; padding: 5px 6px; vertical-align: middle; }
  .th-b { border: 1px solid #000; padding: 5px 6px; font-weight: bold; background: #f8fafc; font-size: 10px; }
  .bg-grey { background: #f1f5f9; }
  .text-right { text-align: right; }
  .text-center { text-align: center; }
  .mono { font-family: DejaVu Sans Mono, monospace; }
  .words { text-align: center; font-weight: bold; font-size: 11px; margin: 10px 0 8px 0; }
  .return-badge { background: #fde68a; padding: 2px 8px; font-weight: bold; display: inline-block; }
  .red { color: #dc2626; }
  .muted { color: #475569; }
</style>
</head>
<body>
@php
  $company = $doc['company'];
  $order = $doc['order'];
  $customer = $doc['customer'];
  $jobSite = $doc['job_site'] ?? null;
  $agreement = $doc['agreement'];
  $totals = $doc['totals'];
  $terms = $doc['terms'];
  $replacementItems = $doc['replacement_items'] ?? [];
@endphp

<table>
  <tr>
    <td style="width: 60%; vertical-align: top;">
      @if(!empty($media['logo_data_uri']))
        <img src="{{ $media['logo_data_uri'] }}" alt="{{ $company['company_name'] }}" style="max-height: 54px; max-width: 210px; margin-bottom: 4px;"><br>
      @else
        <div style="font-size: 14px; font-weight: bold; color: #082e49; text-transform: uppercase;">{{ $company['company_name'] }}</div>
      @endif
      @if(!empty($company['phone']) || !empty($company['authorized_signatory_phone']))
        <div>Tel: {{ $company['phone'] ?? $company['authorized_signatory_phone'] }}</div>
      @endif
      @if(!empty($company['email']))
        <div>email: <strong>{{ $company['email'] }}</strong></div>
      @endif
    </td>
    <td style="width: 40%; text-align: right; vertical-align: top;">
      <div style="font-weight: bold; font-size: 11px;">{{ $doc['city'] ?? 'Kigali' }},&nbsp;&nbsp;{{ $doc['issued_date_medium'] ?? $doc['issued_date_formatted'] }}</div>
      <div class="mono" style="font-size: 10px; color: #0a3654; margin-top: 4px; font-weight: bold;">{{ $doc['document_number'] }} &middot; {{ $order['order_number'] }}</div>
    </td>
  </tr>
</table>

<div class="header-rule"></div>

<div class="title">SCAFFOLDS RENTAL SERVICE SUMMARY AGREEMENTS</div>
<div class="subtitle">
  @if(!empty($order['is_extension']))
    RENTAL SERVICE FEES - EXTENSION @if(!empty($order['parent_order_number'])) (REF: {{ $order['parent_order_number'] }}) @endif
  @else
    RENTAL SERVICE FEES
  @endif
</div>

<div class="box">
  <div class="box-header">TIME ESTIMATION</div>
  <table>
    <tr>
      <td class="td-b" style="width: 20%;">Time Period 1</td>
      <td class="td-b text-center mono" style="width: 24%;">{{ $order['start_date_formatted'] ?? $order['start_date'] }}</td>
      <td class="td-b text-center" style="width: 12%;">Up to</td>
      <td class="td-b text-center mono" style="width: 24%;">{{ $order['expected_return_date_formatted'] ?? $order['expected_return_date'] }}</td>
      <td class="td-b text-right mono" style="width: 20%;"><strong>{{ $order['duration_days'] }} DAYS</strong></td>
    </tr>
    <tr>
      <td class="td-b" colspan="4"><strong>TOTAL ESTIMATED TIME</strong></td>
      <td class="td-b text-right mono bg-grey"><strong>{{ $order['duration_days'] }} &nbsp; DAYS</strong></td>
    </tr>
  </table>
</div>

<div class="box">
  <div class="box-header">RENTAL SERVICE FEE</div>

  @if(count($agreement['daily_items']) > 0)
    <table>
      <thead>
        <tr>
          <th class="th-b text-center" rowspan="2" style="width: 44%;">ITEM DESCRIPTION</th>
          <th class="th-b" style="width: 14%;">QUANTITY</th>
          <th class="th-b" style="width: 16%;">U.PRICE</th>
          <th class="th-b" style="width: 10%;">Duration</th>
          <th class="th-b text-right" style="width: 16%;">TOTAL PRICE</th>
        </tr>
        <tr>
          <th class="th-b" style="font-weight: normal;">{{ $agreement['daily_items'][0]['unit'] ?? 'Pcs' }}</th>
          <th class="th-b" style="font-weight: normal;">({{ $totals['currency'] }} / Unit / Day)</th>
          <th class="th-b" style="font-weight: normal;">Days</th>
          <th class="th-b text-right" style="font-weight: normal;">{{ $totals['currency'] }} / Day</th>
        </tr>
      </thead>
      <tbody>
        @foreach($agreement['daily_items'] as $item)
          <tr>
            <td class="td-b">
              <strong style="text-transform: uppercase;">{{ $item['name'] }}</strong>
              @if(!empty($item['specifications']))
                <div class="muted" style="font-size: 9.5px;">{{ $item['specifications'] }}</div>
              @endif
            </td>
            <td class="td-b text-center mono">{{ $item['quantity'] }}</td>
            <td class="td-b text-center mono">{{ number_format($item['unit_rate']) }}</td>
            <td class="td-b text-center mono">1</td>
            <td class="td-b text-right mono"><strong>{{ number_format($item['daily_line_total'] ?? 0) }}</strong></td>
          </tr>
        @endforeach
      </tbody>
      <tfoot>
        <tr>
          <td class="td-b" colspan="4">TOTAL PRICE PER DAY ({{ $totals['currency'] }}/Day)</td>
          <td class="td-b text-right mono"><strong>{{ number_format($agreement['daily_rate_total']) }}</strong></td>
        </tr>
        <tr>
          <td class="td-b" colspan="4">TOTAL Duration (DAYS)</td>
          <td class="td-b text-right mono bg-grey"><strong>{{ $order['duration_days'] }}</strong></td>
        </tr>
        <tr>
          <td colspan="5" style="height: 8px; border-top: 1px solid #000; border-bottom: 1.5px solid #000;"></td>
        </tr>
        <tr>
          <td class="td-b" colspan="4"><strong>TOTAL RENTAL PRICE ({{ $totals['currency'] }})</strong></td>
          <td class="td-b text-right mono bg-grey"><strong>{{ number_format($agreement['daily_rental_total']) }}</strong></td>
        </tr>
      </tfoot>
    </table>
  @endif

  @if(count($agreement['other_items']) > 0)
    <table>
      <thead>
        <tr>
          <th class="th-b" style="width: 44%;">SET / PERIOD ITEM DESCRIPTION</th>
          <th class="th-b text-center" style="width: 18%;">QUANTITY</th>
          <th class="th-b text-center" style="width: 22%;">U.PRICE ({{ $totals['currency'] }})</th>
          <th class="th-b text-right" style="width: 16%;">TOTAL ({{ $totals['currency'] }})</th>
        </tr>
      </thead>
      <tbody>
        @foreach($agreement['other_items'] as $item)
          <tr>
            <td class="td-b">
              <strong style="text-transform: uppercase;">{{ $item['name'] }}</strong>
              <div class="muted" style="font-size: 9.5px;">{{ $item['rate_period_label'] }}@if(!empty($item['specifications'])) &middot; {{ $item['specifications'] }} @endif</div>
            </td>
            <td class="td-b text-center mono">{{ $item['quantity'] }} {{ $item['unit'] }}</td>
            <td class="td-b text-center mono">{{ number_format($item['unit_rate']) }}</td>
            <td class="td-b text-right mono"><strong>{{ number_format($item['line_subtotal']) }}</strong></td>
          </tr>
        @endforeach
      </tbody>
    </table>
  @endif

  @if($totals['delivery_charge'] > 0 || $totals['discount_amount'] > 0 || $totals['tax_amount'] > 0)
    <table>
      @if($totals['delivery_charge'] > 0)
        <tr>
          <td class="td-b">Transport / Delivery Charge</td>
          <td class="td-b text-right mono" style="width: 24%;">+{{ number_format($totals['delivery_charge']) }} {{ $totals['currency'] }}</td>
        </tr>
      @endif
      @if($totals['discount_amount'] > 0)
        <tr>
          <td class="td-b">Discount</td>
          <td class="td-b text-right mono" style="width: 24%;">-{{ number_format($totals['discount_amount']) }} {{ $totals['currency'] }}</td>
        </tr>
      @endif
      @if($totals['tax_amount'] > 0)
        <tr>
          <td class="td-b">Tax ({{ $totals['tax_rate'] }}%)</td>
          <td class="td-b text-right mono" style="width: 24%;">{{ number_format($totals['tax_amount']) }} {{ $totals['currency'] }}</td>
        </tr>
      @endif
    </table>
  @endif

  @if(count($agreement['other_items']) > 0 || count($agreement['daily_items']) === 0 || $totals['delivery_charge'] > 0 || $totals['discount_amount'] > 0 || $totals['tax_amount'] > 0)
    <table>
      <tr>
        <td class="td-b bg-grey"><strong>GROS TOTAL ({{ $totals['currency'] }})</strong></td>
        <td class="td-b bg-grey text-right mono" style="width: 24%;"><strong>{{ number_format($totals['total_amount']) }} {{ $totals['currency'] }}</strong></td>
      </tr>
    </table>
  @endif

  @if($totals['deposit_amount'] > 0)
    <table>
      <tr>
        <td class="td-b" style="color: #0f766e;">Refundable Security Deposit</td>
        <td class="td-b text-right mono" style="width: 24%; color: #0f766e;"><strong>{{ number_format($totals['deposit_amount']) }} {{ $totals['currency'] }}</strong></td>
      </tr>
    </table>
  @endif
</div>

<div class="words">{{ $totals['amount_in_words'] }}</div>

<div style="margin-bottom: 10px;">
  <span class="return-badge">Return Date/ Next Pay</span>
  <strong style="margin-left: 12px;">{{ $order['return_due_date_formatted'] ?? $order['expected_return_date'] }}</strong>
</div>

<div style="margin-bottom: 12px;">
  <div style="font-weight: bold; margin-bottom: 4px;">NOTE:</div>
  <ol style="margin: 0; padding-left: 16px;">
    <li style="margin-bottom: 3px;">
      @if(count($terms['payment_accounts']) > 0)
        <div>
          Payment Mode, to <strong style="text-transform: uppercase;">{{ $terms['payment_accounts'][0]['channel'] }}</strong>
          on Number <strong class="mono">{{ $terms['payment_accounts'][0]['account_number'] }}</strong>,
          Names: <strong style="text-transform: uppercase;">{{ $terms['payment_accounts'][0]['account_name'] }}</strong>
        </div>
        @foreach(array_slice($terms['payment_accounts'], 1) as $acc)
          <div style="padding-left: 12px;">
            Account: <strong class="mono">{{ $acc['account_number'] }}</strong>
            &nbsp;&nbsp;{{ $acc['account_name'] }}&nbsp;&nbsp;
            <strong style="text-transform: uppercase;">{{ $acc['channel'] }}</strong>
          </div>
        @endforeach
      @else
        Payment Terms: Net {{ $terms['payment_terms_days'] }} days.
      @endif
    </li>
    <li style="margin-bottom: 3px;"><strong>{{ $terms['clauses']['transport_clause'] }}</strong></li>
    <li style="margin-bottom: 3px;"><strong>{{ $terms['clauses']['extension_clause'] }}</strong></li>
    <li class="red"><strong>{{ $terms['clauses']['loss_clause'] }}</strong></li>
  </ol>

  @if(count($replacementItems) > 0)
    <table style="margin-top: 6px; margin-left: 14px; width: 92%;">
      @foreach(array_chunk($replacementItems, 2) as $pair)
        <tr>
          @foreach($pair as $rep)
            <td style="width: 50%; padding: 2px 10px 2px 0;" class="red">
              <strong>{{ $rep['name'] }}</strong>
              <span class="mono" style="float: right;"><strong>{{ number_format($rep['replacement_value']) }} {{ $totals['currency'] }}</strong></span>
            </td>
          @endforeach
          @if(count($pair) === 1)
            <td style="width: 50%;"></td>
          @endif
        </tr>
      @endforeach
    </table>
  @endif

  @if(!empty($terms['footer_notes']))
    <div class="muted" style="font-size: 9.5px; margin-top: 4px;">{{ $terms['footer_notes'] }}</div>
  @endif
</div>

<table style="margin-top: 14px;">
  <tr>
    <td style="width: 56%; vertical-align: top;">
      <div>Scaffolds Owner / NYIRI IBIKWA UKODESHEJE</div>
      <div>{{ $company['company_name'] }}</div>
      @if(!empty($company['authorized_signatory_name']))
        <div style="text-transform: uppercase;">{{ $company['authorized_signatory_name'] }}</div>
      @endif
      @if(!empty($company['authorized_signatory_phone']) || !empty($company['phone']))
        <div class="mono"><strong>{{ $company['authorized_signatory_phone'] ?? $company['phone'] }}</strong></div>
      @endif
      <div style="margin-top: 6px;">
        @if(!empty($media['signature_data_uri']))
          <img src="{{ $media['signature_data_uri'] }}" alt="Signature" style="max-height: 58px; vertical-align: middle; margin-right: 6px;">
        @endif
        @if(!empty($media['stamp_data_uri']))
          <img src="{{ $media['stamp_data_uri'] }}" alt="Stamp" style="max-height: 82px; vertical-align: middle;">
        @endif
      </div>
    </td>
    <td style="width: 44%; vertical-align: top;">
      <div>Scaffolds Tenant / UKODESHEJWE</div>
      <div><strong>{{ $customer['contact_person'] ?: $customer['name'] }}</strong></div>
      @if(!empty($jobSite['site_name']))
        <div class="muted" style="font-size: 9.5px;">{{ $jobSite['site_name'] }}</div>
      @endif
      @if(!empty($jobSite['phone']) || !empty($customer['phone']))
        <div class="mono"><strong>Tel:&nbsp;{{ $jobSite['phone'] ?? $customer['phone'] }}</strong></div>
      @endif
    </td>
  </tr>
</table>
</body>
</html>
