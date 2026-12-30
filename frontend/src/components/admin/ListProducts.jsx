import React, { useEffect } from "react";
import  Loader  from "../layout/Loader";
import toast from "react-hot-toast";
import MDBDataTable from "../shared/DataTable";
import { Link  } from "react-router-dom";
import MetaData from "../layout/MetaData";
import { useDeleteProductMutation, useGetAdminproductsQuery } from "../../redux/api/productsApi";
import AdminLayout from "../layout/AdminLayout";

const ListProducts = () => {

    const { data, isLoading, error } = useGetAdminproductsQuery();

    const [ deleteProduct, { isLoading: isDeleteLoading, error: deleteError, isSuccess }, ] = useDeleteProductMutation();

    
    useEffect(() => {    
        if(error) {
            toast.error(error?.data?.message);
        }

        if(deleteError) {
            toast.error(deleteError?.data?.message);
        }

        if(isSuccess) {
            toast.success("Product Deleted");
        } 

    }, [error, deleteError, isSuccess ]);


    const deleteProductHandler = (id) => {
        deleteProduct(id);
    }


    const setProducts = () => {
          const products = {
            columns:[
                {
                    label:"Name",
                    field:"name",
                    sort:"asc",
                },
                {
                    label:"Stock",
                    field:"stock",
                    sort:"asc",
                },
                {
                    label:"ID",
                    field:"id",
                    sort:"asc",
                },
                {
                    label:"Actions",
                    field:"actions",
                    sort:"asc",
                },
            ],
            rows: [],
          };

          data?.products?.forEach((product) => {
            products.rows.push({
                id: product?._id,
                name: product?.name,
                stock: product?.stock,
                actions: <> 
                <Link to={ `/admin/products/${product?._id}`} className="btn btn-outline-primary" aria-label="Edit product">  <i className="bi bi-pencil-square"></i>  </Link>
                <Link to={ `/admin/products/${product?._id}/upload_images`} className="btn btn-outline-success ms-2" aria-label="Manage product images">  <i className="bi bi-card-image"></i>  </Link>
                <button  className="btn btn-outline-danger ms-2" aria-label="Delete product" onClick={() => deleteProductHandler(product?._id)} disabled={isDeleteLoading}> <i className="bi bi-trash"></i>  </button>
                </>
            })
          })
          
          return products;
    };


    if(isLoading) return <Loader />

    return ( 
          
        
        <AdminLayout> 
            <MetaData title={"All Products"} />
            <h1 className="my-5">{data?.products?.length} Products </h1>


            <MDBDataTable 
            
            data={setProducts()}
            className=""
            bordered
            striped
            hover
            />
             </AdminLayout>
              
    );
};

export default ListProducts;