export function requiredResources(serviceOrder) {
  const quantityByResource = {}
  for (const { service } of serviceOrder.services) {
    for (const { resourceId, quantity } of service.serviceResources) {
      quantityByResource[resourceId] = (quantityByResource[resourceId] || 0) + quantity
    }
  }
  return quantityByResource
}
