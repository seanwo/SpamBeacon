export function message(subject='Example',from='sender@example.invalid',body='Test message.'){
  return 'From: '+from+'\r\nDate: 1 Jan 2025\r\nSubject: '+subject+'\r\n\r\n'+body;
}

export const source=subject=>message(subject);
export const original=name=>source(name)+' Additional content for the minimum message size.';
export const foldedMessage='Received: from test.invalid\r\nFrom: Sender <sender@example.invalid>\r\nSubject: Example\r\n continued\r\n\r\nThis is a local "test".';
