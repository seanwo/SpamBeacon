'use strict';
const reward={
  from:'Rewards Desk',address:'bonus@rewards.example.invalid',
  subject:'Your $500 shopping reward expires tonight',
  headline:'A $500 gift card is waiting for you',
  intro:'Congratulations! Your entry was selected for our weekly shopping giveaway.',
  details:'Confirm your details before midnight to reserve your reward. A small processing fee applies.',
  action:'Claim my reward'
};
const inboxRows=[
  ['Harbor Library','Two holds are ready for pickup','Collect your books from the welcome desk.','10:21 AM'],
  ['Riley Chen','Weekend trail maps','I marked a shorter route on the north side.','9:47 AM','Route.pdf'],
  ['Elm Street Market','Your pickup time is confirmed','We will see you at 4 PM on Friday.','9:22 AM'],
  ['Jules Park','A few ideas for July','How about a picnic at the lake?','8:09 AM'],
  ['Blue Finch Studio','Your prints are ready','The framing desk is open until six.','Sun 4:33 PM'],
  ['Morgan Lee','Garden club schedule','We have a new venue for the summer meetings.','Sun 2:15 PM','Calendar.pdf'],
  ['Northlight Cinema','Your seats are reserved','Show this confirmation at the door.','Sun 1:32 PM'],
  ['Arden Fox','Dinner on Wednesday','I booked a table on the patio.','Sat 6:18 PM'],
  ['River Arts Center','Summer exhibition catalog','Explore this season’s visiting artists.','Sat 11:08 AM','Catalog.pdf'],
  ['The Orchard Post','Five ways to use fresh peaches','Our favorite summer recipes are here.','Fri 4:05 PM']
];
const junkRows=[
  [reward.from,reward.subject,reward.intro,'9:18 AM',reward.address],
  ['Flight Bonus','Unclaimed travel credit','Redeem your voucher for two seats today.','7:45 AM','travel@fly.example.invalid'],
  ['Prize Bulletin','You made our winner list','A surprise awaits inside.','Sun 5:41 PM','news@gifts.example.invalid'],
  ['VIP Offers','Exclusive invitation enclosed','Your invitation will expire in 24 hours.','Sun 3:10 PM','vip@offer.example.invalid'],
  ['Deal Watch','Mystery box clearance','Only a few boxes remain.','Sun 9:24 AM','sale@deals.example.invalid']
];
const recipient='alex@example.invalid';
function messageSource(){
  const date='Mon, 15 Jun 2026 09:18:00 +0000';
  return [
    'Received: from relay.example.invalid (relay.example.invalid [192.0.2.24])',
    ' by inbox.example.invalid with ESMTPS id MX724B for <'+recipient+'>;',
    ' Mon, 15 Jun 2026 09:18:04 +0000',
    'Received: from outbound.rewards.example.invalid ([198.51.100.38])',
    ' by relay.example.invalid with ESMTP id RB53892;',
    ' Mon, 15 Jun 2026 09:18:03 +0000',
    'Authentication-Results: relay.example.invalid;',
    ' spf=fail smtp.mailfrom=rewards.example.invalid;',
    ' dkim=none; dmarc=fail header.from=rewards.example.invalid',
    'Return-Path: <'+reward.address+'>',
    'From: '+reward.from+' <'+reward.address+'>',
    'To: '+recipient,
    'Date: '+date,
    'Message-ID: <gift-726@rewards.example.invalid>',
    'Subject: '+reward.subject,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 7bit',
    '',reward.headline,'',reward.intro,'',reward.details,'',reward.action,
    'Rewards Desk - Member promotions','This offer is subject to availability. One reward per household.',
    'This is an advertisement.'
  ].join('\r\n');
}
