import { REQUIRED_ADDRESS_FIELDS } from './constants/client.constants.js'

export const isCompleteAddress = (address) => REQUIRED_ADDRESS_FIELDS.every((field) => address?.[field]?.trim())
