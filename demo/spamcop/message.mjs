export const sender='Bonus Desk <bonus@offers.example.invalid>';
export const subject='Your unclaimed $300 shopping credit expires today';
export const ip='192.0.2.48';
export const recipient='abuse@network.example.invalid';
export const body='Claim your $300 credit before midnight. Reply with your reward code to activate it.';
export const original=[
  'Delivered-To: demo@example.invalid',
  'Received: from relay.example.invalid by inbox.example.invalid with ESMTP id demo-4218;',
  '        Tue, 14 Jul 2026 10:22:31 +0000',
  'Return-Path: <bounce@offers.example.invalid>',
  'Received: from promotions.example.invalid (['+ip+']) by relay.example.invalid with SMTP;',
  '        Tue, 14 Jul 2026 10:22:29 +0000',
  'Authentication-Results: inbox.example.invalid; spf=fail smtp.mailfrom=offers.example.invalid',
  'Date: Tue, 14 Jul 2026 10:22:28 +0000',
  'Message-ID: <credit-4218@offers.example.invalid>',
  'From: '+sender,'To: demo@example.invalid','Subject: '+subject,
  'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','',body,'','Reward code: DEMO-4218'
].join('\n');
