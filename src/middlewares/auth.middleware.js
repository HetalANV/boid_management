import logger from "../logger/winston.logger.js"
import { verifyERPV2Token } from "../services/verifyErpUser.service.js"
import { ApiResponse } from "../utils/apiResponse.util.js"

export async function verifyERPUser(req, res, next) {
  try {
    const authToken =
      req.headers['auth-token'] ||
      req.headers['authToken'] ||
      req.headers['authtoken'] ||
      req.headers['authorization']


    if (!authToken) {
      logger.error('Authorization token missing')
      return res.status(403).json({ message: 'Authorization token missing' })
    }
      // if (req.headers.source === 'erp') {

      // when source is erp token is verified here
      const payload = await verifyERPV2Token(authToken)
      // } else {
      //   logger.error('Invalid source')
      //   return res
      //     .status(400)
      //     .json(new ApiResponse(400, null, 'Invalid source'))
      // }

      req.user = payload
      next()
  } catch (error) {
    logger.error(`Error in verifying ERP user: ${error.message}`)
    if (error.response) {
      return res
        .status(error.response.status)
        .json(
          new ApiResponse(
            error.response.status,
            null,
            error?.response?.data?.message ||
            error?.message ||
            'Authorization failed'
          )
        )
    } else if (error.message) {
      return res
        .status(500)
        .json(
          new ApiResponse(500, null, 'No response from authorization server')
        )
    } else {
      return res
        .status(500)
        .json(new ApiResponse(500, null, 'Internal Server Error'))
    }
  }
}