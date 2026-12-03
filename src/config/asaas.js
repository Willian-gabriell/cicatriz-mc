const axios = require('axios');

const ASAAS_URLS = {
  sandbox: 'https://sandbox.asaas.com/api/v3',
  production: 'https://api.asaas.com/v3',
};

const asaasEnv = process.env.ASAAS_ENV || 'sandbox';

const asaasClient = axios.create({
  baseURL: ASAAS_URLS[asaasEnv],
  headers: {
    'Content-Type': 'application/json',
    access_token: process.env.ASAAS_API_KEY,
  },
  timeout: 30000,
});

asaasClient.interceptors.request.use((config) => {
  console.log(`[ASAAS] ${config.method.toUpperCase()} ${config.url}`);
  return config;
});

asaasClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const msg = error.response?.data?.errors?.[0]?.description || error.message;
    console.error(`[ASAAS] Erro: ${msg}`);
    throw error;
  }
);

module.exports = { asaasClient, asaasEnv };
