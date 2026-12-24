<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class DocumentShareMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $subjectLine,
        public readonly string $companyName,
        public readonly string $documentLabel,
        public readonly string $documentNumber,
        public readonly string $bodyMessage,
        public readonly ?string $pdfBinary = null,
        public readonly ?string $pdfFilename = null,
        public readonly ?string $replyToAddress = null,
    ) {
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: $this->subjectLine,
            replyTo: $this->replyToAddress ? [$this->replyToAddress] : [],
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.document-share',
            with: [
                'subjectLine' => $this->subjectLine,
                'companyName' => $this->companyName,
                'documentLabel' => $this->documentLabel,
                'documentNumber' => $this->documentNumber,
                'bodyMessage' => $this->bodyMessage,
                'pdfFilename' => $this->pdfFilename,
            ],
        );
    }

    /**
     * @return list<Attachment>
     */
    public function attachments(): array
    {
        if ($this->pdfBinary === null || $this->pdfFilename === null) {
            return [];
        }

        return [
            Attachment::fromData(
                fn () => $this->pdfBinary,
                $this->pdfFilename,
            )->withMime('application/pdf'),
        ];
    }
}
