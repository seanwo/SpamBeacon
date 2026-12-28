'use strict';
// Shared fictional message for the list, reading pane, and original-source tab.
const delivery={
  sender:'Delivery Notifications',
  address:'dispatch@parcel-notice.example.invalid',
  recipient:'alex@example.invalid',
  subject:"We couldn't deliver your package",
  date:'Tue, Dec 15, 2026, 10:24 AM',
  id:'<PL-8042-19@parcel-notice.example.invalid>',
  tracking:'PL-8042-19',
  text:'Our driver was unable to complete your delivery today. Please choose a new delivery time within 24 hours to avoid a return to sender.'
};

function originalSource(){
  return [
    'Delivered-To: '+delivery.recipient,
    'Received: from relay.example.invalid (relay.example.invalid [192.0.2.18])',
    '        by mx.example.invalid with ESMTP id demo8042',
    '        for <'+delivery.recipient+'>; Tue, 15 Dec 2026 10:24:02 -0600',
    'Return-Path: <bounce@relay.example.invalid>',
    'Authentication-Results: mx.example.invalid;',
    '        spf=pass smtp.mailfrom=relay.example.invalid;',
    '        dkim=none; dmarc=fail header.from=parcel-notice.example.invalid',
    'Message-ID: '+delivery.id,
    'Date: Tue, 15 Dec 2026 10:24:00 -0600',
    'From: '+delivery.sender+' <'+delivery.address+'>',
    'To: Alex Jordan <'+delivery.recipient+'>',
    'Subject: '+delivery.subject,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 7bit',
    '',
    'Parcel Lane',
    delivery.subject,
    'Tracking number: '+delivery.tracking,
    '',
    delivery.text,
    '',
    'Reschedule delivery',
    '',
    'Fictional demonstration message. Do not submit.',
    ''
  ].join('\n');
}

function prepareDownload(link){
  link.download='delivery.eml';
  link.href=URL.createObjectURL(new Blob([originalSource().replaceAll('\n','\r\n')],{type:'message/rfc822'}));
}
