<?php

namespace App\Support;

class CurrencyWords
{
    private const ONES = [
        0 => 'zero',
        1 => 'one',
        2 => 'two',
        3 => 'three',
        4 => 'four',
        5 => 'five',
        6 => 'six',
        7 => 'seven',
        8 => 'eight',
        9 => 'nine',
        10 => 'ten',
        11 => 'eleven',
        12 => 'twelve',
        13 => 'thirteen',
        14 => 'fourteen',
        15 => 'fifteen',
        16 => 'sixteen',
        17 => 'seventeen',
        18 => 'eighteen',
        19 => 'nineteen',
    ];

    private const TENS = [
        2 => 'twenty',
        3 => 'thirty',
        4 => 'forty',
        5 => 'fifty',
        6 => 'sixty',
        7 => 'seventy',
        8 => 'eighty',
        9 => 'ninety',
    ];

    private const SCALES = [
        '',
        'thousand',
        'million',
        'billion',
        'trillion',
    ];

    public static function toWords(float $amount, string $currency = 'RWF'): string
    {
        $rounded = (int) round(max(0.0, $amount));
        $words = self::integerToWords($rounded);
        $label = strtoupper(trim($currency)) === 'RWF'
            ? 'Rwandan francs'
            : strtoupper(trim($currency));

        return sprintf('%s %s only', ucfirst($words), $label);
    }

    private static function integerToWords(int $number): string
    {
        if ($number < 20) {
            return self::ONES[$number];
        }

        $chunks = [];
        $scaleIdx = 0;

        while ($number > 0) {
            $chunk = $number % 1000;
            if ($chunk > 0) {
                $chunkWords = self::threeDigitsToWords($chunk);
                if (self::SCALES[$scaleIdx] !== '') {
                    $chunkWords .= ' '.self::SCALES[$scaleIdx];
                }
                array_unshift($chunks, $chunkWords);
            }
            $number = intdiv($number, 1000);
            $scaleIdx++;
        }

        return implode(' ', $chunks);
    }

    private static function threeDigitsToWords(int $number): string
    {
        $parts = [];
        $hundreds = intdiv($number, 100);
        $rem = $number % 100;

        if ($hundreds > 0) {
            $parts[] = self::ONES[$hundreds].' hundred';
        }

        if ($rem > 0) {
            if ($rem < 20) {
                $parts[] = self::ONES[$rem];
            } else {
                $ten = intdiv($rem, 10);
                $unit = $rem % 10;
                $parts[] = $unit > 0
                    ? self::TENS[$ten].'-'.self::ONES[$unit]
                    : self::TENS[$ten];
            }
        }

        return implode(' ', $parts);
    }
}
