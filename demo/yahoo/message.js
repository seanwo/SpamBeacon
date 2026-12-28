'use strict';
const offer={
  sender:'Vacation Club',
  subject:'Your complimentary island getaway is on hold',
  body:[
    'You have been selected for a five-night stay at a beachfront resort.',
    'Reply with your confirmation code ISLAND-407 before midnight to secure your dates. A reservation fee applies.',
    'Vacation Club Reservations'
  ]
};
function originalSource(){
  return [
    'Received: from gateway.example.invalid (gateway.example.invalid [192.0.2.40])',
    ' by mail.example.invalid with ESMTPS id GWM2471 for <alex@example.invalid>;',
    ' Wed, 08 Jul 2026 10:32:14 +0000',
    'Return-Path: <offers@travel.example.invalid>',
    'X-Originating-IP: [198.51.100.74]',
    'Received-SPF: fail (mail.example.invalid: sender is not authorized by travel.example.invalid)',
    'Authentication-Results: mail.example.invalid;',
    ' spf=fail smtp.mailfrom=travel.example.invalid;',
    ' dkim=none;',
    ' dmarc=fail header.from=travel.example.invalid',
    'Delivered-To: alex@example.invalid',
    'Received: from promotions.example.invalid (promotions.example.invalid [198.51.100.74])',
    ' by gateway.example.invalid with ESMTPS id GATE0314',
    ' (version=TLS1_3 cipher=TLS_AES_256_GCM_SHA384);',
    ' Wed, 08 Jul 2026 10:32:12 +0000',
    'Received: from outbound.example.invalid ([203.0.113.12])',
    ' by promotions.example.invalid with SMTP id ISLAND407;',
    ' Wed, 08 Jul 2026 10:32:10 +0000',
    'From: '+offer.sender+' <offers@travel.example.invalid>',
    'To: alex@example.invalid',
    'Reply-To: desk@vacations.example.invalid',
    'Subject: '+offer.subject,
    'Date: Wed, 08 Jul 2026 10:32:08 +0000',
    'Message-ID: <island-407-83@travel.example.invalid>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 7bit',
    '',offer.body.join('\r\n\r\n')
  ].join('\r\n');
}
