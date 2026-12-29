// Requiring this file registers every model (needed before indexes are built).
const names = [
  'User', 'ProviderProfile', 'ServiceCategory', 'Service', 'Availability', 'Booking', 'Payment', 'Refund',
  'Review', 'Notification', 'Complaint', 'SavedProvider', 'PayoutRequest', 'ContactMessage', 'Subscriber', 'Counter',
];
module.exports = Object.fromEntries(names.map((n) => [n, require(`./${n}`)]));
