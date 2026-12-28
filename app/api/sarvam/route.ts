import { processSarvam } from './service'
export async function POST(request: Request) {
  return processSarvam(request)
}
