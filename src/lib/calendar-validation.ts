import { NextResponse } from 'next/server';

export function validateOwnerShip(record : { userId: string } | null | undefined, userID :string ,recordType :'Task' | 'Note' ) : NextResponse | null {
if(!record){
  return NextResponse.json({
    error : `${recordType} Not Found`
  }, {
    status : 404
  })
}
if(record.userId !== userID){
  return NextResponse.json({
error : "Forbidden"
  },{
    status : 403
  })
}
return null
}