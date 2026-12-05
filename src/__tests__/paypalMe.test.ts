import { paypalMeHandle, paypalMePaymentURL } from '../utils/paypalMe';

it('accepts the link formats PayPal hands out and the bare name', () => {
  for (const input of [
    ' HTTPS://PAYPAL.ME/Beispiel/ ',
    'paypal.me/Beispiel',
    'https://www.paypal.me/Beispiel',
    'www.paypal.me/Beispiel',
    'https://www.paypal.com/paypalme/Beispiel',
    'paypal.com/paypalme/Beispiel/',
    'https://paypal.me/Beispiel?country.x=DE&locale.x=de_DE',
    'https://paypal.me/Beispiel/3EUR',
    'https://paypal.me/Beispiel#test',
    'Beispiel',
  ])
    expect(paypalMeHandle(input)).toBe('Beispiel');
});

it('rejects other hosts, schemes and invalid names', () => {
  for (const input of [
    '',
    'http://paypal.me/Beispiel',
    'https://paypal.me.example/Beispiel',
    'https://paypal.me@evil.example/Beispiel',
    'https://evil.example@paypal.me/Beispiel',
    'https://evil.example/paypal.me/Beispiel',
    'https://paypal.me:443/Beispiel',
    'https://www.paypal.com/Beispiel',
    'https://paypal.me/Bei.spiel',
    'https://paypal.me/ABCDEFGHIJKLMNOPQRSTU',
    'Bei spiel',
    'javascript:alert(1)',
  ])
    expect(paypalMeHandle(input)).toBeNull();
});

it('constructs an HTTPS URL with positive exact cents and explicit EUR', () => {
  expect(paypalMePaymentURL('BEISPIEL', 3.2)).toBe(
    'https://paypal.me/BEISPIEL/3.20EUR',
  );
  expect(paypalMePaymentURL('BEISPIEL', 0.01)).toBe(
    'https://paypal.me/BEISPIEL/0.01EUR',
  );
  for (const amount of [0, -1, 0.001, Infinity, NaN])
    expect(paypalMePaymentURL('BEISPIEL', amount)).toBeNull();
  expect(paypalMePaymentURL('example.com/x', 1)).toBeNull();
});
