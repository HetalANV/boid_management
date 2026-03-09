import axios from "axios";
import logger from "../logger/winston.logger.js";
import { ApiError } from "../utils/apierror.util.js";

export const verifyERPToken = async (token) => {
  try {
    // const URL = `${process.env.ERP_TOKEN_URL}/v1/user/verify-user`;
    const URL = `${process.env.ERP_TOKEN_URL}/api/v2/user/verify-user`;

    const config = {
      headers: {
        authToken: token,
        source: "reports",
      },
    };

    const response = await axios.get(URL, config);

    if (response.data.statusCode !== 200) {
      throw new ApiError(401, response.data.message);
    }

    return response.data.data;
  } catch (error) {
    logger.error("Error while verifying ERP token:", error.message);
    throw new ApiError(500, "Internal server error");
  }
};

export const verifyERPV2Token = async (token) => {

  try {
    const URL = `${process.env.ERP_V2_TOKEN_URL}/api/v2/user/verify-user`; 
    // const URL = `${process.env.ERP_V2_TOKEN_URL}/v1/user/verify-user`;
    const config = {
      headers: {
        Authorization: token,
        source: "erp",
        // authToken: token,
      },
    };

    const response = await axios.get(URL, config);

    if (response.status !== 200) {
      throw new ApiError(401, response.data.message);
    }

    return response.data.data;
  } catch (error) {
    logger.error("Error while verifying ERP V2 token:", error.message);
    throw new ApiError(500, "Internal server error");
  }
};
