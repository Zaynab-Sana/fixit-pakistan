// Values preserved from the original frontend (js/app.js and js/advanced.js).
const HOODS = {
  Lahore: ['DHA', 'Gulberg', 'Johar Town', 'Model Town'],
  Islamabad: ['F-7', 'G-11', 'E-11'],
  Rawalpindi: ['Bahria Town', 'Satellite Town'],
  Karachi: ['Clifton', 'Gulshan-e-Iqbal'],
  Faisalabad: ['Madina Town', 'Peoples Colony'],
  Multan: ['Cantt', 'Gulgasht'],
  Peshawar: ['Hayatabad', 'University Town'],
};

module.exports = Object.freeze({
  HOODS,
  CITIES: Object.keys(HOODS),
  SLOTS: ['09:00', '11:00', '13:00', '15:00', '17:00'],
  ROLES: ['customer', 'provider', 'admin'],
  PROVIDER_STATUS: ['Pending', 'Approved', 'Rejected', 'Info Requested'],
  BOOKING_STATUS: ['Pending', 'Confirmed', 'In Progress', 'Completed', 'Cancelled'],
  BOOKING_TRANSITIONS: {
    Pending: ['Confirmed', 'Cancelled'],
    Confirmed: ['In Progress', 'Cancelled'],
    'In Progress': ['Completed'],
    Completed: [],
    Cancelled: [],
  },
  PAYMENT_METHODS: ['Cash', 'Easypaisa Demo', 'JazzCash Demo'],
  BOOKING_PAYMENT_STATUS: ['Unpaid', 'Paid', 'Failed', 'Refunded'],
  PAYMENT_STATUS: ['Success', 'Failed'],
  REFUND_STATUS: ['Requested', 'Refunded', 'Rejected'],
  PAYOUT_STATUS: ['Requested', 'Approved', 'Rejected'],
  COMPLAINT_TYPES: ['Provider did not arrive', 'Service quality', 'Incorrect pricing', 'Payment issue', 'Inappropriate behaviour', 'Other'],
  COMPLAINT_STATUS: ['Open', 'Under Review', 'Waiting for Response', 'Resolved', 'Closed'],
  PRIORITIES: ['Low', 'Normal', 'High'],
  NOTIFICATION_TYPES: ['booking', 'payment', 'refund', 'review', 'provider', 'payout', 'complaint', 'system'],
  MIN_PRICE: 200,
  MIN_SERVICE_MINUTES: 15,
});
