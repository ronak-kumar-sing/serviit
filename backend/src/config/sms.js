const twilio = require('twilio');

// Initialize Twilio client (only if credentials are provided)
let twilioClient = null;

if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
  twilioClient = twilio(
    process.env.TWILIO_ACCOUNT_SID,
    process.env.TWILIO_AUTH_TOKEN
  );
}

/**
 * Generate a 6-digit OTP
 * @returns {string} 6-digit OTP
 */
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

/**
 * Send OTP via SMS or log to console in development
 * @param {string} phoneNumber - 10-digit phone number (without country code)
 * @param {string} otp - 6-digit OTP
 * @returns {Promise<{success: boolean, mode: string}>}
 */
const sendOTP = async (phoneNumber, otp) => {
  // Format phone number with country code (India +91)
  const formattedPhone = `+91${phoneNumber}`;

  // Development mode: Log OTP to console
  if (process.env.NODE_ENV === 'development' || !twilioClient) {
    console.log('═══════════════════════════════════════════');
    console.log(`📱 OTP for ${phoneNumber}: ${otp}`);
    console.log('═══════════════════════════════════════════');
    return { success: true, mode: 'console' };
  }

  // Production mode: Send via Twilio
  try {
    await twilioClient.messages.create({
      body: `Your Serviit verification code is: ${otp}. Valid for 10 minutes. Do not share this code with anyone.`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: formattedPhone,
    });

    console.log(`✅ OTP sent to ${phoneNumber}`);
    return { success: true, mode: 'sms' };
  } catch (error) {
    console.error('❌ Twilio error:', error.message);
    throw new Error('Failed to send OTP. Please try again.');
  }
};

/**
 * Send custom SMS message
 * @param {string} phoneNumber - 10-digit phone number
 * @param {string} message - Message content
 * @returns {Promise<{success: boolean}>}
 */
const sendSMS = async (phoneNumber, message) => {
  const formattedPhone = `+91${phoneNumber}`;

  if (process.env.NODE_ENV === 'development' || !twilioClient) {
    console.log(`📱 SMS to ${phoneNumber}: ${message}`);
    return { success: true, mode: 'console' };
  }

  try {
    await twilioClient.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: formattedPhone,
    });

    return { success: true, mode: 'sms' };
  } catch (error) {
    console.error('❌ SMS error:', error.message);
    throw new Error('Failed to send SMS');
  }
};

module.exports = {
  generateOTP,
  sendOTP,
  sendSMS,
};
