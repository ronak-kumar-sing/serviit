/**
 * Standardized API response class
 * Ensures consistent response format across all endpoints
 */
class ApiResponse {
  /**
   * Create an API response
   * @param {number} statusCode - HTTP status code
   * @param {*} data - Response data
   * @param {string} message - Response message
   */
  constructor(statusCode, data, message = 'Success') {
    this.statusCode = statusCode;
    this.success = statusCode < 400;
    this.message = message;
    this.data = data;
    this.timestamp = new Date().toISOString();
  }

  /**
   * Create a success response
   * @param {*} data - Response data
   * @param {string} message - Success message
   * @returns {ApiResponse}
   */
  static success(data, message = 'Success') {
    return new ApiResponse(200, data, message);
  }

  /**
   * Create a created response (201)
   * @param {*} data - Created resource data
   * @param {string} message - Success message
   * @returns {ApiResponse}
   */
  static created(data, message = 'Created successfully') {
    return new ApiResponse(201, data, message);
  }

  /**
   * Create a no content response (204)
   * @param {string} message - Success message
   * @returns {ApiResponse}
   */
  static noContent(message = 'Deleted successfully') {
    return new ApiResponse(204, null, message);
  }
}

module.exports = ApiResponse;
